import { checkHealth } from "@outreachiq/shared/health";
import { createLogger, errorFields } from "@outreachiq/shared/logger";
import { createPrisma } from "@outreachiq/shared/prisma";
import { createEmailQueue } from "@outreachiq/shared/queue";
import { createRedis } from "@outreachiq/shared/redis";
import { createShutdown, onShutdownSignal, type ShutdownStep } from "@outreachiq/shared/shutdown";
import { loadWorkerConfig } from "./config/env";
import { createEmailProcessor, RetryLaterError } from "./processors/emailProcessor";
import { createResendProvider } from "./providers/resendProvider";
import { createSimulatedProvider } from "./providers/simulatedProvider";
import { startSweeper } from "./services/sweeper";

const config = loadWorkerConfig(process.env);
const logger = createLogger({ service: "worker", level: config.LOG_LEVEL });
const prisma = createPrisma(config.DATABASE_URL);
const redis = createRedis(config.REDIS_URL, logger);

const steps: ShutdownStep[] = [
  { name: "redis", run: async () => redis.disconnect() },
  { name: "database", run: () => prisma.$disconnect() },
];
const shutdown = createShutdown({ logger, steps });
onShutdownSignal(shutdown);

try {
  const { ready } = await checkHealth({ prisma, redis }, logger, 10_000);
  if (!ready) throw new Error("PostgreSQL or Redis is unavailable");

  const { queue, close } = createEmailQueue({
    redisUrl: config.REDIS_URL,
    logger,
    role: "consumer",
    retryBaseMs: config.RETRY_DELAY_SECONDS * 1_000,
    maxPerSecond: config.EMAILS_PER_SECOND,
  });
  // Added in front, so work stops before the connections it needs are closed.
  steps.unshift({ name: "queue", run: close });

  queue.on("failed", (job, error) => {
    // The processor has already logged an ordinary retry.
    if (error instanceof RetryLaterError) return;
    logger.error("job_failed", { jobId: job.id, ...job.data, ...errorFields(error) });
  });
  const provider =
    config.EMAIL_PROVIDER === "resend"
      ? createResendProvider({ apiKey: config.RESEND_API_KEY!, from: config.EMAIL_FROM! })
      : createSimulatedProvider({ delayMs: config.SIMULATED_DELAY_MS });
  const processEmail = createEmailProcessor({
    prisma,
    redis,
    provider,
    logger,
    unsubscribeSecret: config.UNSUBSCRIBE_SECRET,
    publicApiUrl: config.PUBLIC_API_URL,
    publicWebUrl: config.PUBLIC_WEB_URL,
    logSecrets: config.NODE_ENV === "development" && config.EMAIL_PROVIDER === "simulated",
  });
  queue
    .process(config.WORKER_CONCURRENCY, processEmail)
    .catch((error: unknown) => logger.error("queue_processing_stopped", errorFields(error)));

  const sweeper = startSweeper({
    prisma,
    queue,
    logger,
    intervalMs: config.SWEEP_INTERVAL_SECONDS * 1_000,
    stuckAfterMs: config.STUCK_AFTER_SECONDS * 1_000,
    idempotencyWindowMs: provider.idempotencyWindowMs,
    dailyLimit: config.DAILY_EMAIL_LIMIT,
  });
  steps.unshift({ name: "sweeper", run: sweeper.stop });

  logger.info("worker_started", {
    environment: config.NODE_ENV,
    provider: provider.name,
    concurrency: config.WORKER_CONCURRENCY,
    maxPerSecond: config.EMAILS_PER_SECOND,
  });
} catch (error) {
  logger.error("worker_start_failed", errorFields(error));
  await shutdown("start_failed", 1);
}
