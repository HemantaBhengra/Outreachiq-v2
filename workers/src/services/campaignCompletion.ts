import type { Logger } from "@outreachiq/shared/logger";
import type { PrismaClient } from "@outreachiq/shared/prisma";

/**
 * Closes campaigns that have no unfinished deliveries. Safe to call at any time
 * and from several workers: the conditions are part of the update itself.
 * Without a campaign ID it checks every campaign.
 */
export async function completeFinishedCampaigns(
  prisma: PrismaClient,
  logger: Logger,
  campaignId?: string
): Promise<void> {
  const open = { id: campaignId, status: { in: ["QUEUED" as const, "PROCESSING" as const] } };
  const completedAt = new Date();

  // FAILED only when every delivery failed. This must run first, because the
  // second update would also match those campaigns.
  const failed = await prisma.campaign.updateMany({
    where: { ...open, deliveries: { some: {}, every: { status: "FAILED" } } },
    data: { status: "FAILED", completedAt },
  });
  const completed = await prisma.campaign.updateMany({
    where: { ...open, deliveries: { none: { status: { in: ["PENDING", "QUEUED", "PROCESSING"] } } } },
    data: { status: "COMPLETED", completedAt },
  });

  if (failed.count + completed.count > 0) {
    logger.info("campaigns_finished", { campaignId, completed: completed.count, failed: failed.count });
  }
}
