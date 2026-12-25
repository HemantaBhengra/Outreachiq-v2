import { errorFields, type Logger } from "@outreachiq/shared/logger";
import { personalize } from "@outreachiq/shared/personalize";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import type { TestEmailJob } from "@outreachiq/shared/queue";
import { type EmailProvider, EmailRejectedError } from "../providers/emailProvider";

/** The result of an email that belongs to no campaign delivery. */
export type DirectEmailResult = { outcome: "accepted" | "failed" | "skipped" };

interface TestEmailOptions {
  prisma: PrismaClient;
  provider: EmailProvider;
  log: Logger;
  jobId: string | number;
  signal: AbortSignal;
}

/**
 * Sends a campaign to its own author. It is not a delivery, so it never appears
 * in the campaign's numbers. A temporary error is thrown, and Bull tries again.
 */
export async function sendTestEmail(
  { testCampaignId, userId }: TestEmailJob,
  { prisma, provider, log, jobId, signal }: TestEmailOptions
): Promise<DirectEmailResult> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: testCampaignId, userId },
    include: { user: { select: { name: true, email: true } } },
  });
  if (!campaign) return { outcome: "skipped" };

  const { user } = campaign;
  const id = `test-${jobId}`;
  try {
    await provider.send({
      to: user.email,
      replyTo: user.email,
      subject: `[Test] ${personalize(campaign.subject, user)}`,
      // A real link here would unsubscribe the author from their own emails.
      text: `${personalize(campaign.body, user)}\n\n--\nThis is a test. Each recipient gets their own unsubscribe link here.\n`,
      headers: {},
      tags: { delivery_id: id, user_id: userId },
      idempotencyKey: id,
      signal,
    });
  } catch (error) {
    log.warn("test_email_error", { provider: provider.name, ...errorFields(error) });
    if (error instanceof EmailRejectedError) return { outcome: "failed" };
    throw error;
  }
  return { outcome: "accepted" };
}
