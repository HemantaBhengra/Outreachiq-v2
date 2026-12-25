import type { Logger } from "./logger";
import type { PrismaClient } from "./prisma";
import { type EmailQueue, emailJobOptions } from "./queue";

const BATCH_SIZE = 500;

interface DispatchOptions {
  prisma: PrismaClient;
  queue: Pick<EmailQueue, "addBulk">;
  logger: Logger;
}

interface DispatchFilter {
  campaignId?: string;
  /** Only deliveries that have been waiting since before this time. */
  pendingSince?: Date;
}

/**
 * Moves PENDING deliveries from PostgreSQL into the queue.
 *
 * PostgreSQL and Redis cannot share a transaction, so a crash is possible
 * between any two steps. Each step is therefore safe to repeat: a delivery
 * stays PENDING until its job is in Redis, and adding the same job twice has no
 * effect. The API calls this after a launch, and the worker repeats it for
 * anything left behind.
 */
export async function dispatchPending(
  { prisma, queue, logger }: DispatchOptions,
  { campaignId, pendingSince }: DispatchFilter = {}
): Promise<number> {
  let dispatched = 0;
  let lastId = "";

  // Batches keep memory use constant however large the campaign is.
  while (true) {
    const batch = await prisma.emailDelivery.findMany({
      where: {
        id: { gt: lastId },
        status: "PENDING",
        campaignId,
        updatedAt: pendingSince && { lt: pendingSince },
      },
      select: { id: true, campaignId: true },
      orderBy: { id: "asc" },
      take: BATCH_SIZE,
    });
    const last = batch.at(-1);
    if (!last) break;
    lastId = last.id;

    const jobs = await queue.addBulk(
      batch.map((delivery) => ({
        data: { deliveryId: delivery.id, campaignId: delivery.campaignId },
        opts: emailJobOptions(delivery.id),
      }))
    );
    // Bull does not report errors for single jobs; those jobs just have no ID.
    if (jobs.some((job) => !job.id)) throw new Error("Redis did not accept every job");

    // A worker may already have started some of these, so only move PENDING ones.
    await prisma.emailDelivery.updateMany({
      where: { id: { in: batch.map((delivery) => delivery.id) }, status: "PENDING" },
      data: { status: "QUEUED" },
    });
    dispatched += batch.length;
  }

  if (dispatched > 0) logger.info("jobs_created", { campaignId, jobs: dispatched });
  return dispatched;
}
