import type { Logger } from "@outreachiq/shared/logger";
import type { CampaignRepository } from "../repositories/campaign.repository";
import type { RecipientRepository } from "../repositories/recipient.repository";
import type { SuppressionRepository } from "../repositories/suppression.repository";
import type { UserRepository } from "../repositories/user.repository";
import type { DailyLimit } from "../utils/dailyLimit";
import { AppError, notFoundError, serviceUnavailable } from "../utils/errors";
import type { CampaignInput, CampaignListInput, CampaignUpdate } from "../validators/campaign.validator";
import type { PageInput } from "../validators/common";

interface CampaignServiceOptions {
  campaigns: CampaignRepository;
  recipients: RecipientRepository;
  users: UserRepository;
  suppressions: SuppressionRepository;
  dailyLimit: DailyLimit;
  logger: Logger;
  /** Puts the saved deliveries of a campaign into the queue. */
  dispatch: (campaignId: string) => void;
  queueTest: (campaignId: string, userId: string) => Promise<unknown>;
}

const noRecipients = () => new AppError(409, "NO_ELIGIBLE_RECIPIENTS", "The campaign has nobody to send to");

export type CampaignService = ReturnType<typeof createCampaignService>;

export function createCampaignService({
  campaigns,
  recipients,
  users,
  suppressions,
  dailyLimit,
  logger,
  dispatch,
  queueTest,
}: CampaignServiceOptions) {
  const get = async (userId: string, id: string) => {
    const campaign = await campaigns.find(userId, id);
    if (!campaign) throw notFoundError("Campaign");
    return campaign;
  };

  /**
   * Writes include the allowed status in the query, so a launch cannot slip in
   * between a check and the write. Only when nothing matched do we look up why.
   */
  const refuse = async (userId: string, id: string, code: string, message: string): Promise<never> => {
    await get(userId, id); // Throws 404 if it does not exist.
    throw new AppError(409, code, message);
  };
  const refuseNotDraft = (userId: string, id: string) =>
    refuse(userId, id, "CAMPAIGN_NOT_DRAFT", "Only a draft campaign can be changed");

  return {
    get,
    list: (userId: string, input: CampaignListInput) => campaigns.list(userId, input),
    create: (userId: string, input: CampaignInput) => campaigns.create(userId, input),

    async update(userId: string, id: string, input: CampaignUpdate) {
      return (await campaigns.updateDraft(userId, id, input)) ?? refuseNotDraft(userId, id);
    },

    async remove(userId: string, id: string) {
      if (await campaigns.removeInactive(userId, id)) return;
      await refuse(userId, id, "CAMPAIGN_ACTIVE", "A campaign cannot be deleted while it is being sent");
    },

    async listRecipients(userId: string, id: string, page: PageInput) {
      await get(userId, id);
      return recipients.listForCampaign(userId, id, page);
    },

    async addRecipients(userId: string, id: string, recipientIds: string[]) {
      const result = await campaigns.addRecipients(userId, id, recipientIds);
      if (result === "not_draft") return refuseNotDraft(userId, id);
      if (result === "recipient_not_found") throw notFoundError("One or more recipients");
      if ("suppressedIds" in result) {
        throw new AppError(409, "RECIPIENT_SUPPRESSED", "Some recipients have opted out of your emails", {
          recipientIds: result.suppressedIds,
        });
      }
      return result;
    },

    async removeRecipients(userId: string, id: string, recipientIds: string[]) {
      const result = await campaigns.removeRecipients(userId, id, recipientIds);
      if (result === "not_draft") await refuseNotDraft(userId, id);
    },

    /** Adds everyone in the group who has not opted out. */
    async addGroup(userId: string, id: string, groupId: string) {
      const result = await campaigns.addGroup(userId, id, groupId);
      if (result === "not_draft") return refuseNotDraft(userId, id);
      if (result === "group_not_found") throw notFoundError("Group");
      return result;
    },

    /** Cancels what is still waiting. Emails that are being sent right now cannot be called back. */
    async stop(userId: string, id: string) {
      const cancelled = await campaigns.stop(userId, id);
      if (cancelled === null) return refuse(userId, id, "CAMPAIGN_NOT_ACTIVE", "This campaign is not being sent");
      logger.info("campaign_stopped", { campaignId: id, cancelled });
      return { cancelled };
    },

    /** Goes only to the author's own address, so it cannot be used to email others. */
    async sendTest(userId: string, id: string) {
      const campaign = await get(userId, id);
      if (campaign.status !== "DRAFT") return refuseNotDraft(userId, id);
      const user = await users.findById(userId);
      if (!user) throw notFoundError("User");
      if (await suppressions.has(userId, user.email)) {
        throw new AppError(409, "RECIPIENT_SUPPRESSED", "Your own address has opted out of your emails");
      }
      await dailyLimit.use(userId, 1);
      await queueTest(id, userId).catch((error: unknown) => {
        throw serviceUnavailable(error);
      });
      return { email: user.email };
    },

    /** The worker launches it when the time comes. Until then it cannot be changed. */
    async schedule(userId: string, id: string, sendAt: Date) {
      const { recipientCount } = await get(userId, id);
      if (recipientCount === 0) throw noRecipients();
      await dailyLimit.checkPossible(recipientCount);
      return (await campaigns.schedule(userId, id, sendAt)) ?? refuseNotDraft(userId, id);
    },

    async unschedule(userId: string, id: string) {
      return (
        (await campaigns.unschedule(userId, id)) ??
        refuse(userId, id, "CAMPAIGN_NOT_SCHEDULED", "This campaign is not waiting to be sent")
      );
    },

    async launch(userId: string, id: string) {
      const result = await dailyLimit.guard(() => campaigns.launch(userId, id, dailyLimit.limit));
      if (result === "wrong_status") return refuseNotDraft(userId, id);
      if (result === "no_recipients") throw noRecipients();
      logger.info("campaign_launched", { campaignId: id, ...result });

      dispatch(id);
      return { campaignId: id, status: "QUEUED" as const, ...result };
    },
  };
}
