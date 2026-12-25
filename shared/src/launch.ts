import { useDailyLimit } from "./dailyLimit";
import type { PrismaClient } from "./prisma";

interface LaunchOptions {
  userId: string;
  campaignId: string;
  /** What the campaign must be now. A scheduled one must also be due. */
  from: "DRAFT" | "SCHEDULED";
  dailyLimit: number;
}

/**
 * Saves the launch in one transaction: the campaign becomes QUEUED and gets
 * one PENDING delivery per eligible recipient, or nothing changes at all.
 * Throws DailyLimitError. The API uses it for a launch, the worker for a
 * scheduled one.
 */
export async function launchCampaign(
  prisma: PrismaClient,
  { userId, campaignId, from, dailyLimit }: LaunchOptions
): Promise<{ deliveries: number; suppressed: number } | "wrong_status" | "no_recipients"> {
  const noRecipients = new Error("no recipients");
  try {
    return await prisma.$transaction(
      async (tx) => {
        const now = new Date();
        // Of several simultaneous launches, only one finds the row in this status.
        const claim = await tx.campaign.updateMany({
          where: { id: campaignId, userId, status: from, ...(from === "SCHEDULED" && { scheduledAt: { lte: now } }) },
          data: { status: "QUEUED", launchedAt: now, scheduleError: null },
        });
        if (claim.count === 0) return "wrong_status" as const;

        const recipients = await tx.campaignRecipient.count({ where: { campaignId } });
        // Copied inside PostgreSQL, so a large campaign is never loaded into memory.
        const deliveries = await tx.$executeRaw`
          INSERT INTO "EmailDelivery" ("id", "campaignId", "recipientId", "email", "name", "createdAt", "updatedAt")
          SELECT replace(gen_random_uuid()::text, '-', ''), member."campaignId", recipient."id",
                 recipient."email", recipient."name", now() AT TIME ZONE 'UTC', now() AT TIME ZONE 'UTC'
          FROM "CampaignRecipient" member
          JOIN "Recipient" recipient ON recipient."id" = member."recipientId"
          WHERE member."campaignId" = ${campaignId}
            AND NOT EXISTS (
              SELECT 1 FROM "Suppression" suppression
              WHERE suppression."userId" = ${userId} AND suppression."email" = recipient."email"
            )`;
        // Throwing undoes the change to QUEUED.
        if (deliveries === 0) throw noRecipients;
        await useDailyLimit(tx, userId, deliveries, dailyLimit);
        return { deliveries, suppressed: recipients - deliveries };
      },
      { timeout: 30_000 }
    );
  } catch (error) {
    if (error === noRecipients) return "no_recipients";
    throw error;
  }
}
