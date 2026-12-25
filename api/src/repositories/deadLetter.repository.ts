import { useDailyLimit } from "@outreachiq/shared/dailyLimit";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import { type Page, pageArgs, toPage } from "../utils/pagination";
import type { PageInput } from "../validators/common";

const deadStatuses = { in: ["FAILED" as const, "UNKNOWN" as const] };

export type DeadLetterRepository = ReturnType<typeof createDeadLetterRepository>;

/**
 * A dead letter is a delivery that needs a person: it failed for good, or a
 * crash hid its result. PostgreSQL holds the list, so it survives losing Redis.
 */
export const createDeadLetterRepository = (prisma: PrismaClient) => ({
  async list(userId: string, page: PageInput): Promise<Page<object>> {
    const where = { status: deadStatuses, campaign: { userId } };
    const [rows, total] = await Promise.all([
      prisma.emailDelivery.findMany({
        where,
        select: {
          id: true,
          campaignId: true,
          email: true,
          status: true,
          attemptCount: true,
          lastError: true,
          failedAt: true,
          campaign: { select: { name: true } },
        },
        orderBy: [{ failedAt: "desc" }, { id: "desc" }],
        ...pageArgs(page),
      }),
      prisma.emailDelivery.count({ where }),
    ]);
    const data = rows.map(({ campaign, email, ...row }) => ({
      ...row,
      campaignName: campaign.name,
      recipientEmail: email,
    }));
    return toPage(data, total, page);
  },

  /** Counts as one more email. Makes the delivery PENDING with all its attempts, and reopens its campaign. */
  retry: (userId: string, id: string, dailyLimit: number): Promise<{ campaignId: string } | "not_found" | "not_failed" | "stopped"> =>
    prisma.$transaction(async (tx) => {
      const delivery = await tx.emailDelivery.findFirst({
        where: { id, campaign: { userId } },
        select: { campaignId: true, campaign: { select: { status: true } } },
      });
      if (!delivery) return "not_found";
      if (delivery.campaign.status === "STOPPED") return "stopped";

      // Of several simultaneous retries, only one still finds a dead letter.
      const { count } = await tx.emailDelivery.updateMany({
        where: { id, status: deadStatuses },
        data: { status: "PENDING", attemptCount: 0, lastError: null, failedAt: null },
      });
      if (count === 0) return "not_failed";

      await useDailyLimit(tx, userId, 1, dailyLimit);
      await tx.campaign.updateMany({
        where: { id: delivery.campaignId, status: { in: ["COMPLETED", "FAILED"] } },
        data: { status: "PROCESSING", completedAt: null },
      });
      return { campaignId: delivery.campaignId };
    }),
});
