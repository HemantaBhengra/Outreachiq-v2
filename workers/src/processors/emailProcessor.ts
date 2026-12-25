import { errorFields, type Logger } from "@outreachiq/shared/logger";
import { personalize } from "@outreachiq/shared/personalize";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import {
  emailJobSchema,
  MAX_ATTEMPTS,
  passwordResetJobSchema,
  testEmailJobSchema,
  verifyEmailJobSchema,
} from "@outreachiq/shared/queue";
import type { Redis } from "@outreachiq/shared/redis";
import { createUnsubscribeTokens } from "@outreachiq/shared/unsubscribe";
import { type EmailProvider, EmailRejectedError } from "../providers/emailProvider";
import { completeFinishedCampaigns } from "../services/campaignCompletion";
import { addUnsubscribe } from "../services/emailContent";
import { sendAccountEmail } from "./accountEmails";
import { type DirectEmailResult, sendTestEmail } from "./testEmail";

/** Shorter than the shutdown limit, so a stopping worker can finish its sends. */
const SEND_TIMEOUT_MS = 10_000;

interface ProcessorOptions {
  prisma: PrismaClient;
  redis: Redis;
  provider: EmailProvider;
  logger: Logger;
  /** For unsubscribe links. */
  unsubscribeSecret: string;
  publicApiUrl: string;
  /** For password reset links. */
  publicWebUrl: string;
  /** Development only. See sendAccountEmail. */
  logSecrets?: boolean;
  sendTimeoutMs?: number;
}

export type EmailResult =
  | { outcome: "accepted"; messageId: string }
  | { outcome: "failed" | "suppressed" | "cancelled" }
  | { outcome: "skipped"; reason: "not_found" | "already_handled" };

/** Thrown so that Bull runs the job again after a delay. */
export class RetryLaterError extends Error {
  override name = "RetryLaterError";
}

/** Handles one job from the queue. */
export function createEmailProcessor({
  prisma,
  redis,
  provider,
  logger,
  unsubscribeSecret,
  publicApiUrl,
  publicWebUrl,
  logSecrets = false,
  sendTimeoutMs = SEND_TIMEOUT_MS,
}: ProcessorOptions) {
  const unsubscribeTokens = createUnsubscribeTokens(unsubscribeSecret);

  return async (job: { id: string | number; data: unknown }): Promise<EmailResult | DirectEmailResult> => {
    const test = testEmailJobSchema.safeParse(job.data);
    if (test.success) {
      const log = logger.child({ jobId: job.id, campaignId: test.data.testCampaignId });
      const signal = AbortSignal.timeout(sendTimeoutMs);
      const result = await sendTestEmail(test.data, { prisma, provider, log, jobId: job.id, signal });
      log.info("test_email_finished", { ...result });
      return result;
    }
    const reset = passwordResetJobSchema.safeParse(job.data);
    const verify = verifyEmailJobSchema.safeParse(job.data);
    if (reset.success || verify.success) {
      const log = logger.child({ jobId: job.id });
      const options = {
        prisma, redis, provider, log, publicWebUrl, logSecrets, signal: AbortSignal.timeout(sendTimeoutMs),
      };
      const result = reset.success
        ? await sendAccountEmail("reset", reset.data.passwordResetUserId, options)
        : await sendAccountEmail("verify", verify.data!.verifyEmailUserId, options);
      log.info(reset.success ? "password_reset_email_finished" : "verification_email_finished", { ...result });
      return result;
    }

    const { deliveryId, campaignId } = emailJobSchema.parse(job.data);
    const log = logger.child({ jobId: job.id, deliveryId, campaignId });

    const result = await sendDelivery(deliveryId, log);
    if (result.outcome !== "skipped") await completeFinishedCampaigns(prisma, log, campaignId);
    log.info("job_finished", { ...result });
    return result;
  };

  async function sendDelivery(id: string, log: Logger): Promise<EmailResult> {
    // The claim. Only one worker can move the row to PROCESSING, so a duplicate
    // job stops here. PENDING is allowed because a job can start before the
    // dispatcher has marked its delivery as QUEUED.
    const claim = await prisma.emailDelivery.updateMany({
      where: { id, status: { in: ["PENDING", "QUEUED"] } },
      data: { status: "PROCESSING", attemptCount: { increment: 1 } },
    });
    const delivery = await prisma.emailDelivery.findUnique({
      where: { id },
      include: { campaign: { include: { user: { select: { email: true, emailVerifiedAt: true } } } }, recipient: { select: { name: true } } },
    });
    if (!delivery) return { outcome: "skipped", reason: "not_found" };
    if (claim.count === 0) return { outcome: "skipped", reason: "already_handled" };

    const { campaign } = delivery;
    // Stopping cancels every waiting delivery at once. This catches one that was
    // being sent at that moment, failed, and was waiting for another attempt.
    if (campaign.status === "STOPPED") {
      await prisma.emailDelivery.update({ where: { id }, data: { status: "CANCELLED" } });
      return { outcome: "cancelled" };
    }
    await prisma.campaign.updateMany({
      where: { id: campaign.id, status: "QUEUED" },
      data: { status: "PROCESSING" },
    });

    // Checked now, not at launch: the recipient may have opted out since.
    const suppression = await prisma.suppression.findUnique({
      where: { userId_email: { userId: campaign.userId, email: delivery.email } },
    });
    if (suppression || !delivery.recipient) {
      await prisma.emailDelivery.update({ where: { id }, data: { status: "SUPPRESSED" } });
      return { outcome: "suppressed" };
    }

    const person = { name: delivery.name ?? delivery.recipient.name, email: delivery.email };

    // The provider already accepted this email once and reported later that it
    // failed. With the old key it would repeat that answer instead of sending.
    const { providerMessageId } = delivery;
    const idempotencyKey = providerMessageId ? `${id}-${providerMessageId}` : id;

    let messageId: string;
    try {
      ({ messageId } = await provider.send({
        to: delivery.email,
        // Only a confirmed address: otherwise answers could be aimed at a stranger.
        replyTo: campaign.user.emailVerifiedAt ? campaign.user.email : undefined,
        subject: personalize(campaign.subject, person),
        ...addUnsubscribe(
          personalize(campaign.body, person),
          { userId: campaign.userId, email: delivery.email },
          unsubscribeTokens,
          publicApiUrl
        ),
        tags: { delivery_id: id, user_id: campaign.userId },
        idempotencyKey,
        signal: AbortSignal.timeout(sendTimeoutMs),
      }));
    } catch (error) {
      // The database counts the attempts, not Bull, so the count survives a
      // crash and the loss of a job in Redis.
      const { attemptCount } = delivery;
      const retry = !(error instanceof EmailRejectedError) && attemptCount < MAX_ATTEMPTS;
      log.warn("provider_error", { provider: provider.name, attemptCount, retry, ...errorFields(error) });

      const lastError = error instanceof Error ? error.message : "Unknown error";
      // Matching the attempt number means a worker that was too slow, and has
      // been replaced, cannot overwrite the newer attempt.
      const { count } = await prisma.emailDelivery.updateMany({
        where: { id, status: "PROCESSING", attemptCount },
        data: retry
          ? { status: "QUEUED", lastError }
          : { status: "FAILED", lastError, failedAt: new Date() },
      });
      if (count === 0) return { outcome: "skipped", reason: "already_handled" };
      if (retry) throw new RetryLaterError(lastError);
      return { outcome: "failed" };
    }

    // Outside the try block: if saving fails, the email was still accepted, so
    // it must not be recorded as FAILED. The sweep recovers it instead.
    // A webhook may already have saved a later state, which must not be undone.
    await prisma.emailDelivery.updateMany({
      where: { id, status: { in: ["PENDING", "QUEUED", "PROCESSING", "UNKNOWN", "CANCELLED"] } },
      data: {
        status: "ACCEPTED",
        sentAt: new Date(),
        providerMessageId: messageId,
        lastError: null,
        failedAt: null,
      },
    });
    return { outcome: "accepted", messageId };
  }
}
