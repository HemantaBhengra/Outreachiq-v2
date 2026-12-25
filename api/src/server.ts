import { once } from "node:events";
import { createServer } from "node:http";
import { checkHealth } from "@outreachiq/shared/health";
import { createLogger, errorFields } from "@outreachiq/shared/logger";
import { createPrisma } from "@outreachiq/shared/prisma";
import { createEmailQueue } from "@outreachiq/shared/queue";
import { createRedis } from "@outreachiq/shared/redis";
import { createShutdown, onShutdownSignal, type ShutdownStep } from "@outreachiq/shared/shutdown";
import { createApp } from "./app";
import { loadApiConfig } from "./config/env";

const config = loadApiConfig(process.env);
const logger = createLogger({ service: "api", level: config.LOG_LEVEL });
const prisma = createPrisma(config.DATABASE_URL);
const redis = createRedis(config.REDIS_URL, logger);

const steps: ShutdownStep[] = [
  { name: "redis", run: async () => redis.disconnect() },
  { name: "database", run: () => prisma.$disconnect() },
];
const shutdown = createShutdown({ logger, steps });
onShutdownSignal(shutdown);

try {
  // Fail at startup rather than on the first request. After startup, the
  // clients reconnect on their own and /ready reports any outage.
  const { ready } = await checkHealth({ prisma, redis }, logger, 10_000);
  if (!ready) throw new Error("PostgreSQL or Redis is unavailable");

  const { queue, close } = createEmailQueue({ redisUrl: config.REDIS_URL, logger, role: "producer" });
  // Added in front, so requests finish before the connections they need are closed.
  steps.unshift({ name: "queue", run: close });

  const server = createServer(createApp({ config, logger, prisma, redis, queue }));
  server.listen(config.API_PORT);
  await once(server, "listening");
  steps.unshift({
    name: "http",
    run: async () => {
      // Stops new connections and waits for requests in progress.
      server.close();
      await once(server, "close");
    },
  });
  logger.info("api_started", { port: config.API_PORT, environment: config.NODE_ENV });
} catch (error) {
  logger.error("api_start_failed", errorFields(error));
  await shutdown("start_failed", 1);
}
