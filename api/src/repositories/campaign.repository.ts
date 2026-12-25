import { returnToDailyLimit } from "@outreachiq/shared/dailyLimit";
import { launchCampaign } from "@outreachiq/shared/launch";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import { toDeliveryStats } from "../utils/deliveryStats";
import { newestFirst, type Page, pageArgs, toPage } from "../utils/pagination";
import { isMissingReference, isNotFound } from "../utils/prismaErrors";
import type { CampaignInput, CampaignListInput, CampaignUpdate } from "../validators/campaign.validator";

const summaryFields = {
  id: true,
  name: true,
  subject: true,
  status: true,
  scheduledAt: true,
  scheduleError: true,
  launchedAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { recipients: true } },
} as const;
const detailFields = { ...summaryFields, body: true } as const;

export type CampaignRepository = ReturnType<typeof createCampaignRepository>;

/** Every method takes the user ID and uses it in the query itself. */
export function createCampaignRepository(prisma: PrismaClient) {
  /** Counts deliveries for all the given campaigns with one query. */
  const addStats = async <Row extends { id: string; _count: { recipients: number } }>(rows: Row[]) => {
    const groups = await prisma.emailDelivery.groupBy({
      by: ["campaignId", "status"],
      where: { campaignId: { in: rows.map((row) => row.id) } },
      _count: true,
    });
    return rows.map(({ _count, ...row }) => ({
      ...row,
      recipientCount: _count.recipients,
      deliveries: toDeliveryStats(groups.filter((group) => group.campaignId === row.id)),
    }));
  };
  const addStatsToOne = async <Row extends { id: string; _count: { recipients: number } }>(row: Row) =>
    (await addStats([row]))[0]!;

  /** Changes a campaign only while it has the given status. Null if it does not. */
  const move = async (
    userId: string,
    id: string,
    status: "DRAFT" | "SCHEDULED",
    data: CampaignUpdate & { status?: "DRAFT" | "SCHEDULED"; scheduledAt?: Date | null; scheduleError?: null }
  ) => {
    try {
      return await addStatsToOne(
        await prisma.campaign.update({ where: { id, userId, status }, data, select: detailFields })
      );
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  };

  /**
   * Runs a change to a draft's recipients. The update locks the campaign row
   * until the transaction ends, so a launch cannot start halfway through.
   */
  const changeDraft = <Result>(
    userId: string,
    id: string,
    change: (tx: Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0]) => Promise<Result>
  ): Promise<Result | "not_draft"> =>
    prisma.$transaction(async (tx) => {
      const { count } = await tx.campaign.updateMany({
        where: { id, userId, status: "DRAFT" },
        data: { updatedAt: new Date() },
      });
      return count === 0 ? "not_draft" : change(tx);
    });

  return {
    async list(userId: string, input: CampaignListInput): Promise<Page<object>> {
      const where = { userId, status: input.status };
      const [rows, total] = await Promise.all([
        prisma.campaign.findMany({ where, select: summaryFields, orderBy: newestFirst, ...pageArgs(input) }),
        prisma.campaign.count({ where }),
      ]);
      return toPage(await addStats(rows), total, input);
    },

    async find(userId: string, id: string) {
      const row = await prisma.campaign.findUnique({ where: { id, userId }, select: detailFields });
      return row && addStatsToOne(row);
    },

    async create(userId: string, data: CampaignInput) {
      return addStatsToOne(await prisma.campaign.create({ data: { ...data, userId }, select: detailFields }));
    },

    /** Null means there is no such draft. */
    async updateDraft(userId: string, id: string, data: CampaignUpdate) {
      return move(userId, id, "DRAFT", data);
    },

    /** False means the campaign does not exist or is being sent. */
    async removeInactive(userId: string, id: string): Promise<boolean> {
      const { count } = await prisma.campaign.deleteMany({
        where: { id, userId, status: { notIn: ["QUEUED", "PROCESSING"] } },
      });
      return count === 1;
    },

    async addRecipients(userId: string, id: string, recipientIds: string[]) {
      try {
        return await changeDraft(userId, id, async (tx) => {
          const owned = await tx.recipient.findMany({
            where: { userId, id: { in: recipientIds } },
            select: { id: true, email: true },
          });
          if (owned.length !== recipientIds.length) return "recipient_not_found" as const;

          const suppressions = await tx.suppression.findMany({
            where: { userId, email: { in: owned.map((recipient) => recipient.email) } },
            select: { email: true },
          });
          if (suppressions.length > 0) {
            const emails = new Set(suppressions.map((suppression) => suppression.email));
            return { suppressedIds: owned.filter(({ email }) => emails.has(email)).map((one) => one.id) };
          }

          const { count } = await tx.campaignRecipient.createMany({
            data: recipientIds.map((recipientId) => ({ campaignId: id, recipientId })),
            skipDuplicates: true,
          });
          return { added: count };
        });
      } catch (error) {
        // The recipient was deleted between the check and the insert.
        if (isMissingReference(error)) return "recipient_not_found" as const;
        throw error;
      }
    },

    launch: (userId: string, campaignId: string, dailyLimit: number) =>
      launchCampaign(prisma, { userId, campaignId, from: "DRAFT", dailyLimit }),

    /** Copied inside PostgreSQL, so the size of the group does not matter. */
    addGroup: (userId: string, id: string, groupId: string) =>
      changeDraft(userId, id, async (tx) => {
        if ((await tx.recipientGroup.count({ where: { id: groupId, userId } })) === 0) return "group_not_found" as const;
        const added = await tx.$executeRaw`
          INSERT INTO "CampaignRecipient" ("campaignId", "recipientId", "createdAt")
          SELECT ${id}, recipient."id", now() AT TIME ZONE 'UTC'
          FROM "RecipientGroupMember" member
          JOIN "Recipient" recipient ON recipient."id" = member."recipientId"
          WHERE member."groupId" = ${groupId}
            AND NOT EXISTS (
              SELECT 1 FROM "Suppression" suppression
              WHERE suppression."userId" = ${userId} AND suppression."email" = recipient."email"
            )
          ON CONFLICT DO NOTHING`;
        const [row] = await tx.$queryRaw<{ count: number }[]>`
          SELECT count(*)::int AS "count"
          FROM "RecipientGroupMember" member
          JOIN "Recipient" recipient ON recipient."id" = member."recipientId"
          JOIN "Suppression" suppression
            ON suppression."userId" = ${userId} AND suppression."email" = recipient."email"
          WHERE member."groupId" = ${groupId}`;
        return { added, optedOut: row!.count };
      }),

    /**
     * Returns how many emails were cancelled, or null if it is not being sent.
     * A worker claims a delivery with one update, so each delivery is either
     * claimed or cancelled, never both.
     */
    stop: (userId: string, id: string): Promise<number | null> =>
      prisma.$transaction(async (tx) => {
        const { count: stopped } = await tx.campaign.updateMany({
          where: { id, userId, status: { in: ["QUEUED", "PROCESSING"] } },
          data: { status: "STOPPED", completedAt: new Date() },
        });
        if (stopped === 0) return null;
        const { count } = await tx.emailDelivery.updateMany({
          where: { campaignId: id, status: { in: ["PENDING", "QUEUED"] } },
          data: { status: "CANCELLED" },
        });
        const { launchedAt } = await tx.campaign.findUniqueOrThrow({ where: { id }, select: { launchedAt: true } });
        if (launchedAt) await returnToDailyLimit(tx, userId, count, launchedAt);
        return count;
      }),

    /** Null means there is no such draft. */
    schedule: (userId: string, id: string, scheduledAt: Date) =>
      move(userId, id, "DRAFT", { status: "SCHEDULED", scheduledAt, scheduleError: null }),

    /** Null means it is not waiting, for example because it was just launched. */
    unschedule: (userId: string, id: string) => move(userId, id, "SCHEDULED", { status: "DRAFT", scheduledAt: null }),

    removeRecipients: (userId: string, id: string, recipientIds: string[]) =>
      changeDraft(userId, id, (tx) =>
        tx.campaignRecipient.deleteMany({ where: { campaignId: id, recipientId: { in: recipientIds } } })
      ),
  };
}
