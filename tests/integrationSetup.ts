import { execFileSync } from "node:child_process";
import { checkHealth } from "@outreachiq/shared/health";
import { createLogger } from "@outreachiq/shared/logger";
import { createPrisma } from "@outreachiq/shared/prisma";
import { createRedis } from "@outreachiq/shared/redis";
import type { TestProject } from "vitest/node";
import { assertSafeTestEnvironment } from "./safeEnvironment";
import { TEST_WORKERS, workerDatabaseUrl } from "./workerDatabase";

/**
 * Runs once before the integration tests: checks the services, applies
 * the migrations to one database, then copies it for each test worker.
 */
export default async function setup(project: TestProject): Promise<void> {
  const env = project.config.env as Record<string, string>;
  assertSafeTestEnvironment(env);

  const logger = createLogger({ service: "test-setup", write: () => {} });
  const prisma = createPrisma(env.DATABASE_URL!);
  const redis = createRedis(env.REDIS_URL!, logger);
  try {
    const { ready } = await checkHealth({ prisma, redis }, logger);
    if (!ready) {
      throw new Error('Test services are not running. Start them with "npm run test:infra:up".');
    }
    execFileSync(process.execPath, ["../node_modules/prisma/build/index.js", "migrate", "deploy"], {
      cwd: "api",
      env: { ...process.env, ...env },
      stdio: "pipe",
      timeout: 60_000,
    });
  } finally {
    redis.disconnect();
    await prisma.$disconnect();
  }

  const nameOf = (url: string) => new URL(url).pathname.slice(1);
  const adminUrl = new URL(env.DATABASE_URL!);
  adminUrl.pathname = "/postgres";
  const admin = createPrisma(adminUrl.href);
  try {
    for (let worker = 1; worker <= TEST_WORKERS; worker += 1) {
      const copy = nameOf(workerDatabaseUrl(env.DATABASE_URL!, worker));
      await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${copy}" WITH (FORCE)`);
      await admin.$executeRawUnsafe(`CREATE DATABASE "${copy}" TEMPLATE "${nameOf(env.DATABASE_URL!)}"`);
    }
  } finally {
    await admin.$disconnect();
  }
}
