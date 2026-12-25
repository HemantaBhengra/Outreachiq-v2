import type { PrismaClient } from "@outreachiq/shared/prisma";
import { newestFirst, type Page, pageArgs, toPage } from "../utils/pagination";
import { isDuplicate, isNotFound } from "../utils/prismaErrors";
import type { PageInput } from "../validators/common";
import type { RecipientInput, RecipientListInput, RecipientUpdate } from "../validators/recipient.validator";

const fields = { id: true, name: true, email: true, createdAt: true, updatedAt: true } as const;

interface RecipientRow {
  id: string;
  name: string;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface RecipientView extends RecipientRow {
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
    return rows.map((row) => ({ ...row, status: emails.has(row.email) ? "SUPPRESSED" : "SUBSCRIBED" }));
  };
  const addStatusToOne = async (userId: string, row: RecipientRow) => (await addStatus(userId, [row]))[0]!;

  return {
    async list(userId: string, input: RecipientListInput): Promise<Page<RecipientView>> {
      // % and _ are wildcards in SQL LIKE. Escape them so they match literally.
      const contains = input.search?.replace(/[\\%_]/g, "\\$&");
      const match = { contains, mode: "insensitive" as const };
      const where = { userId, ...(contains ? { OR: [{ name: match }, { email: match }] } : {}) };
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

    /** Existing contacts keep their name. Returns how many were new. */
    async createMany(userId: string, rows: RecipientInput[]): Promise<number> {
      const { count } = await prisma.recipient.createMany({
        data: rows.map((row) => ({ ...row, userId })),
        skipDuplicates: true,
      });
      return count;
    },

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
