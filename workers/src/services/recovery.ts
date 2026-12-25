import type { Logger } from "@outreachiq/shared/logger";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import { MAX_ATTEMPTS } from "@outreachiq/shared/queue";

/** A queued delivery is only checked this rarely, because long waits are normal. */
const LOST_JOB_MS = 15 * 60 * 1_000;

interface RecoveryOptions {
  prisma: PrismaClient;
  logger: Logger;
  /** A delivery that is PROCESSING for longer than this lost its worker. */
  stuckAfterMs: number;
  idempotencyWindowMs: number;
}

/**
 * Finds deliveries that no job will finish and makes them PENDING, so the next
 * dispatch queues them again.
 */
export async function recoverDeliveries({
  prisma,
  logger,
  stuckAfterMs,
  idempotencyWindowMs,
}: RecoveryOptions): Promise<void> {
  const now = Date.now();
  const stuck = { status: "PROCESSING" as const, updatedAt: { lt: new Date(now - stuckAfterMs) } };

  // The worker stopped somewhere between claiming the delivery and saving the
  // result, so the provider may already have the email. Sending again is safe
  // only while the provider still remembers the idempotency key. createdAt is
  // never later than the first attempt, so the age is never underestimated.
  const retried = await prisma.emailDelivery.updateMany({
    where: {
      ...stuck,
      attemptCount: { lt: MAX_ATTEMPTS },
      createdAt: { gt: new Date(now - idempotencyWindowMs + stuckAfterMs) },
    },
    data: { status: "PENDING" },
  });

  // Otherwise a person decides, using the dead-letter list.
  const unknown = await prisma.emailDelivery.updateMany({
    where: {
      ...stuck,
      OR: [
        { attemptCount: { gte: MAX_ATTEMPTS } },
        { createdAt: { lte: new Date(now - idempotencyWindowMs + stuckAfterMs) } },
      ],
    },
    data: {
      status: "UNKNOWN",
      failedAt: new Date(),
      lastError: "The worker stopped before it could save the result. The email may have been sent.",
    },
  });

  // Redis may have lost the job. If it did not, adding the job again has no
  // effect, because Bull ignores an ID it already has.
  const requeued = await prisma.emailDelivery.updateMany({
    where: { status: "QUEUED", updatedAt: { lt: new Date(now - LOST_JOB_MS) } },
    data: { status: "PENDING" },
  });

  if (retried.count + unknown.count + requeued.count > 0) {
    logger.warn("deliveries_recovered", {
      retried: retried.count,
      unknown: unknown.count,
      requeued: requeued.count,
    });
  }
}
