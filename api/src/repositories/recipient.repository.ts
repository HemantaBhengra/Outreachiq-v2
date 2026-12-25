import type { PrismaClient } from "@outreachiq/shared/prisma";
import { newestFirst, type Page, pageArgs, toPage } from "../utils/pagination";
import { isDuplicate, isNotFound } from "../utils/prismaErrors";
import type { PageInput } from "../validators/common";
import type { RecipientInput, RecipientListInput, RecipientUpdate } from "../validators/recipient.validator";

const fields = {
  id: true,
  name: true,
  email: true,
  createdAt: true,
  updatedAt: true,
  groups: { select: { group: { select: { id: true, name: true } } }, orderBy: { group: { name: "asc" } } },
} as const;

interface RecipientRow {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
  groups: { group: { id: string; name: string } }[];
}

export interface RecipientView extends Omit<RecipientRow, "groups"> {
  groups: { id: string; name: string }[];
  status: "SUBSCRIBED" | "SUPPRESSED";
}

export type RecipientRepository = ReturnType<typeof createRecipientRepository>;

/** Every method takes the user ID and uses it in the query itself. */
export function createRecipientRepository(prisma: PrismaClient) {
  /** Status comes from the suppression list, with one query however many rows there are. */
  const addStatus = async (userId: string, rows: RecipientRow[]): Promise<RecipientView[]> => {
    const suppressed = await prisma.suppression.findMany({
      where: { userId, email: { in: rows.map((row) => row.email) } },
      select: { email: true },
    });
    const emails = new Set(suppressed.map((row) => row.email));
    return rows.map(({ groups, ...row }) => ({
      ...row,
      groups: groups.map(({ group }) => group),
      status: emails.has(row.email) ? "SUPPRESSED" : "SUBSCRIBED",
    }));
  };
  const addStatusToOne = async (userId: string, row: RecipientRow) => (await addStatus(userId, [row]))[0]!;

  return {
    async list(userId: string, input: RecipientListInput): Promise<Page<RecipientView>> {
      // % and _ are wildcards in SQL LIKE. Escape them so they match literally.
      const contains = input.search?.replace(/[\\%_]/g, "\\$&");
      const match = { contains, mode: "insensitive" as const };
      const where = {
        userId,
        ...(input.groupId && { groups: { some: { groupId: input.groupId } } }),
        ...(contains ? { OR: [{ name: match }, { email: match }] } : {}),
      };
      const [rows, total] = await Promise.all([
        prisma.recipient.findMany({ where, select: fields, orderBy: newestFirst, ...pageArgs(input) }),
        prisma.recipient.count({ where }),
      ]);
      return toPage(await addStatus(userId, rows), total, input);
    },

    async listForCampaign(userId: string, campaignId: string, page: PageInput): Promise<Page<RecipientView>> {
      const where = { userId, campaigns: { some: { campaignId } } };
      const [rows, total] = await Promise.all([
        prisma.recipient.findMany({ where, select: fields, orderBy: newestFirst, ...pageArgs(page) }),
        prisma.recipient.count({ where }),
      ]);
      return toPage(await addStatus(userId, rows), total, page);
    },

    async find(userId: string, id: string): Promise<RecipientView | null> {
      const row = await prisma.recipient.findUnique({ where: { id, userId }, select: fields });
      return row && addStatusToOne(userId, row);
    },

    async create(userId: string, data: RecipientInput): Promise<RecipientView | "duplicate"> {
      try {
        const row = await prisma.recipient.create({ data: { ...data, userId }, select: fields });
        return await addStatusToOne(userId, row);
      } catch (error) {
        if (isDuplicate(error)) return "duplicate";
        throw error;
      }
    },

    /**
     * Existing contacts keep their name. Returns how many were new. With a group,
     * everyone in the list joins it, also those who already existed.
     */
    createMany: (userId: string, rows: RecipientInput[], groupId?: string): Promise<number | "group_not_found"> =>
      prisma.$transaction(async (tx) => {
        if (groupId && (await tx.recipientGroup.count({ where: { id: groupId, userId } })) === 0) {
          return "group_not_found";
        }
        const { count } = await tx.recipient.createMany({
          data: rows.map((row) => ({ ...row, userId })),
          skipDuplicates: true,
        });
        if (groupId) {
          const members = await tx.recipient.findMany({
            where: { userId, email: { in: rows.map((row) => row.email) } },
            select: { id: true },
          });
          await tx.recipientGroupMember.createMany({
            data: members.map(({ id }) => ({ groupId, recipientId: id })),
            skipDuplicates: true,
          });
        }
        return count;
      }),

    async update(
      userId: string,
      id: string,
      data: RecipientUpdate
    ): Promise<RecipientView | "duplicate" | "not_found"> {
      try {
        const row = await prisma.recipient.update({ where: { id, userId }, data, select: fields });
        return await addStatusToOne(userId, row);
      } catch (error) {
        if (isDuplicate(error)) return "duplicate";
        if (isNotFound(error)) return "not_found";
        throw error;
      }
    },

    async remove(userId: string, id: string): Promise<boolean> {
      const { count } = await prisma.recipient.deleteMany({ where: { id, userId } });
      return count === 1;
    },
  };
}
