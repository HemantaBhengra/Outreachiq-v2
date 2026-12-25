import { DailyLimitError } from "@outreachiq/shared/dailyLimit";
import { dispatchPending } from "@outreachiq/shared/dispatch";
import { launchCampaign } from "@outreachiq/shared/launch";
import { errorFields, type Logger } from "@outreachiq/shared/logger";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import type { EmailQueue } from "@outreachiq/shared/queue";

interface SchedulerOptions {
  prisma: PrismaClient;
  queue: EmailQueue;
  logger: Logger;
  dailyLimit: number;
}

/**
 * Launches the scheduled campaigns whose time has come. Safe with several
 * workers, because only one can claim a campaign. A campaign that cannot start
 * becomes a draft again and says why.
 */
export async function launchDueCampaigns({ prisma, queue, logger, dailyLimit }: SchedulerOptions): Promise<void> {
  const due = await prisma.campaign.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
    select: { id: true, userId: true },
    orderBy: { scheduledAt: "asc" },
    take: 100,
  });
  for (const { id: campaignId, userId } of due) {
    const giveBack = async (scheduleError: string) => {
      await prisma.campaign.updateMany({
        where: { id: campaignId, status: "SCHEDULED" },
        data: { status: "DRAFT", scheduledAt: null, scheduleError },
      });
      logger.warn("scheduled_launch_refused", { campaignId });
    };
    try {
      const result = await launchCampaign(prisma, { userId, campaignId, from: "SCHEDULED", dailyLimit });
      if (result === "wrong_status") continue;
      if (result === "no_recipients") {
        await giveBack("There was nobody to send to.");
        continue;
      }
      logger.info("campaign_launched", { campaignId, scheduled: true, ...result });
      // If this fails, a later sweep queues the deliveries.
      await dispatchPending({ prisma, queue, logger }, { campaignId });
    } catch (error) {
      if (error instanceof DailyLimitError) await giveBack(error.message);
      else logger.error("scheduled_launch_failed", { campaignId, ...errorFields(error) });
    }
  }
}
