import { createLogger } from "@outreachiq/shared/logger";
import { createPrisma } from "@outreachiq/shared/prisma";
import { createEmailQueue } from "@outreachiq/shared/queue";
import { createRedis } from "@outreachiq/shared/redis";
import { afterAll, beforeEach } from "vitest";
import { assertSafeTestEnvironment } from "./safeEnvironment";

/** Real connections to this worker's test services, emptied before each test. */
export function useTestServices() {
  assertSafeTestEnvironment(process.env);
  const lines: string[] = [];
  const logger = createLogger({ service: "test", write: (line) => lines.push(line) });
  const prisma = createPrisma(process.env.DATABASE_URL!);
  const redis = createRedis(process.env.REDIS_URL!, logger);
  const { queue, close } = createEmailQueue({ redisUrl: process.env.REDIS_URL!, logger, role: "producer" });

  beforeEach(async () => {
    lines.length = 0;
    await redis.flushdb();
    await prisma.user.deleteMany(); // Everything else is deleted by cascade.
  });
  afterAll(async () => {
    await close();
    redis.disconnect();
    await prisma.$disconnect();
  });
  return { lines, logger, prisma, redis, queue };
}
