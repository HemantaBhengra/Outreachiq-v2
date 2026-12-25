import { DailyLimitError, useDailyLimit } from "@outreachiq/shared/dailyLimit";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import { AppError } from "./errors";

export type DailyLimit = ReturnType<typeof createDailyLimit>;

/** The daily email limit, with errors that can be shown to the client. */
export function createDailyLimit(prisma: PrismaClient, limit: number) {
  const guard = async <Result>(action: () => Promise<Result>): Promise<Result> => {
    try {
      return await action();
    } catch (error) {
      if (error instanceof DailyLimitError) throw new AppError(409, "DAILY_LIMIT", error.message);
      throw error;
    }
  };
  return {
    limit,
    guard,
    use: (userId: string, emails: number) => guard(() => useDailyLimit(prisma, userId, emails, limit)),
    /** For a later day: is it more than any single day allows? */
    async checkPossible(emails: number) {
      if (emails > limit) {
        throw new AppError(
          409,
          "DAILY_LIMIT",
          `This campaign has ${emails} recipients, and you can send ${limit} emails a day.`
        );
      }
    },
  };
}
