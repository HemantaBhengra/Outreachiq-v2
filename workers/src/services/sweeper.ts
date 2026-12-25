import { dispatchPending } from "@outreachiq/shared/dispatch";
import { errorFields, type Logger } from "@outreachiq/shared/logger";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import type { EmailQueue } from "@outreachiq/shared/queue";
import { completeFinishedCampaigns } from "./campaignCompletion";
import { recoverDeliveries } from "./recovery";
import { launchDueCampaigns } from "./scheduler";

interface SweeperOptions {
  prisma: PrismaClient;
  queue: EmailQueue;
  logger: Logger;
  intervalMs: number;
  stuckAfterMs: number;
  idempotencyWindowMs: number;
  dailyLimit: number;
}

/**
 * Starts scheduled campaigns, and repairs work that a crash or a Redis outage left half done: deliveries that
 * never reached the queue or were being sent by a worker that died, and finished campaigns that were not closed.
 */
export function startSweeper({
  prisma,
  queue,
  logger,
  intervalMs,
  stuckAfterMs,
  idempotencyWindowMs,
  dailyLimit,
}: SweeperOptions) {
  let running: Promise<void> | undefined;

  const sweep = async () => {
    try {
      await launchDueCampaigns({ prisma, queue, logger, dailyLimit });
      await recoverDeliveries({ prisma, logger, stuckAfterMs, idempotencyWindowMs });
      // Newer deliveries are probably being dispatched by the API right now.
      const pendingSince = new Date(Date.now() - intervalMs);
      await dispatchPending({ prisma, queue, logger }, { pendingSince });
      await completeFinishedCampaigns(prisma, logger);
    } catch (error) {
      logger.error("sweep_failed", errorFields(error));
    }
  };
  const tick = () => {
    // Skip a turn when the previous sweep is still running.
    running ??= sweep().finally(() => {
      running = undefined;
    });
  };

  tick();
  const timer = setInterval(tick, intervalMs);
  return {
    async stop(): Promise<void> {
      clearInterval(timer);
      await running;
    },
  };
}
