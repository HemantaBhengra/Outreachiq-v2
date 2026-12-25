import type { DeadLetterRepository } from "../repositories/deadLetter.repository";
import type { DailyLimit } from "../utils/dailyLimit";
import { AppError, notFoundError } from "../utils/errors";
import type { PageInput } from "../validators/common";

export type DeadLetterService = ReturnType<typeof createDeadLetterService>;

export const createDeadLetterService = (
  deadLetters: DeadLetterRepository,
  dailyLimit: DailyLimit,
  dispatch: (campaignId: string) => void
) => ({
  list: (userId: string, page: PageInput) => deadLetters.list(userId, page),

  async retry(userId: string, id: string) {
    const result = await dailyLimit.guard(() => deadLetters.retry(userId, id, dailyLimit.limit));
    if (result === "not_found") throw notFoundError("Delivery");
    if (result === "stopped") {
      throw new AppError(409, "CAMPAIGN_STOPPED", "You stopped this campaign, so its emails cannot be sent again");
    }
    if (result === "not_failed") {
      throw new AppError(409, "DELIVERY_NOT_FAILED", "Only a failed delivery can be retried");
    }
    dispatch(result.campaignId);
  },
});
