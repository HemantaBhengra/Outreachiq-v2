import type { PrismaClient } from "./prisma";

type Database = Pick<PrismaClient, "$executeRaw" | "$queryRaw">;

/** Emails a user has used up today. Days change at midnight UTC. */
export async function usedToday(prisma: Database, userId: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    SELECT "count" FROM "EmailUsage" WHERE "userId" = ${userId} AND "day" = (now() AT TIME ZONE 'UTC')::date`;
  return rows[0]?.count ?? 0;
}

/**
 * Counts emails against the user's daily limit, or throws and counts nothing.
 * The check and the addition are one statement, so simultaneous launches cannot
 * pass the limit together. The count is separate from the deliveries, so
 * deleting a campaign does not give its emails back.
 */
export async function useDailyLimit(prisma: Database, userId: string, emails: number, limit: number): Promise<void> {
  const counted =
    emails <= limit &&
    (await prisma.$executeRaw`
      INSERT INTO "EmailUsage" ("userId", "day", "count")
      VALUES (${userId}, (now() AT TIME ZONE 'UTC')::date, ${emails})
      ON CONFLICT ("userId", "day") DO UPDATE SET "count" = "EmailUsage"."count" + EXCLUDED."count"
      WHERE "EmailUsage"."count" + EXCLUDED."count" <= ${limit}`) === 1;
  if (!counted) throw new DailyLimitError(emails, limit, Math.max(0, limit - (await usedToday(prisma, userId))));
}

/** Gives back emails that were counted on the given day but never sent. */
export async function returnToDailyLimit(prisma: Database, userId: string, emails: number, countedAt: Date): Promise<void> {
  const day = countedAt.toISOString().slice(0, 10);
  await prisma.$executeRaw`
    UPDATE "EmailUsage" SET "count" = GREATEST(0, "count" - ${emails})
    WHERE "userId" = ${userId} AND "day" = ${day}::date`;
}

export class DailyLimitError extends Error {
  override name = "DailyLimitError";
  constructor(emails: number, limit: number, left: number) {
    super(
      `This needs ${emails} of your ${limit} emails a day, and you have ${left} left today. ` +
        "The count starts again at midnight UTC."
    );
  }
}
