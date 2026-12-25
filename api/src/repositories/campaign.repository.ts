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
      try {
        return await addStatsToOne(
          await prisma.campaign.update({
            where: { id, userId, status: "DRAFT" },
            data,
            select: detailFields,
          })
        );
      } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
      }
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

    /**
     * Saves the launch in one transaction: the campaign becomes QUEUED and gets
     * one PENDING delivery per eligible recipient, or nothing changes at all.
     */
    async launch(userId: string, id: string) {
      const noRecipients = new Error("no recipients");
      try {
        return await prisma.$transaction(
          async (tx) => {
            // Of several simultaneous launches, only one finds the row in DRAFT.
            const claim = await tx.campaign.updateMany({
              where: { id, userId, status: "DRAFT" },
              data: { status: "QUEUED", launchedAt: new Date() },
            });
            if (claim.count === 0) return "not_draft" as const;

            const recipients = await tx.campaignRecipient.count({ where: { campaignId: id } });
            // Copied inside PostgreSQL, so a large campaign is never loaded into memory.
            const deliveries = await tx.$executeRaw`
              INSERT INTO "EmailDelivery" ("id", "campaignId", "recipientId", "email", "name", "createdAt", "updatedAt")
              SELECT replace(gen_random_uuid()::text, '-', ''), member."campaignId", recipient."id",
                     recipient."email", recipient."name", now() AT TIME ZONE 'UTC', now() AT TIME ZONE 'UTC'
              FROM "CampaignRecipient" member
              JOIN "Recipient" recipient ON recipient."id" = member."recipientId"
              WHERE member."campaignId" = ${id}
                AND NOT EXISTS (
                  SELECT 1 FROM "Suppression" suppression
                  WHERE suppression."userId" = ${userId} AND suppression."email" = recipient."email"
                )`;
            // Throwing undoes the change to QUEUED.
            if (deliveries === 0) throw noRecipients;
            return { deliveries, suppressed: recipients - deliveries };
          },
          { timeout: 30_000 }
        );
      } catch (error) {
        if (error === noRecipients) return "no_recipients" as const;
        throw error;
      }
    },

    removeRecipients: (userId: string, id: string, recipientIds: string[]) =>
      changeDraft(userId, id, (tx) =>
        tx.campaignRecipient.deleteMany({ where: { campaignId: id, recipientId: { in: recipientIds } } })
      ),
  };
}
