import type { PrismaClient } from "@outreachiq/shared/prisma";
import { isMissingReference } from "../utils/prismaErrors";

export type SuppressionReason = "UNSUBSCRIBED" | "BOUNCED" | "COMPLAINED";
export type SuppressionRepository = ReturnType<typeof createSuppressionRepository>;

export const createSuppressionRepository = (prisma: PrismaClient) => ({
  has: async (userId: string, email: string): Promise<boolean> =>
    (await prisma.suppression.count({ where: { userId, email } })) > 0,

  /** Safe to repeat. An existing entry keeps its first reason. */
  async add(userId: string, email: string, reason: SuppressionReason): Promise<void> {
    try {
      await prisma.suppression.createMany({ data: { userId, email, reason }, skipDuplicates: true });
    } catch (error) {
      // The account was deleted, so it sends nothing any more.
      if (!isMissingReference(error)) throw error;
    }
  },
});
