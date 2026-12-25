import { randomUUID } from "node:crypto";
import { createEmailCodes } from "@outreachiq/shared/emailVerification";
import { errorFields, type Logger } from "@outreachiq/shared/logger";
import { createPasswordResets } from "@outreachiq/shared/passwordReset";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import type { Redis } from "@outreachiq/shared/redis";
import { type EmailProvider, EmailRejectedError } from "../providers/emailProvider";
import type { DirectEmailResult } from "./testEmail";

interface AccountEmailOptions {
  prisma: PrismaClient;
  redis: Redis;
  provider: EmailProvider;
  log: Logger;
  publicWebUrl: string;
  /** Development only: writes the secret to the log, because no email arrives. */
  logSecrets: boolean;
  signal: AbortSignal;
}

// The texts never contain the user's name: anyone can register someone else's
// address and could use the name to put their own text in the email.
const emails = {
  async reset(userId: string, { redis, publicWebUrl }: AccountEmailOptions) {
    const url = new URL("/reset-password", publicWebUrl);
    // Behind the #, so browsers never send it to a server or put it in a log.
    url.hash = `token=${await createPasswordResets(redis).issue(userId)}`;
    return {
      secret: url.href,
      subject: "Reset your OutreachIQ password",
      text:
        `Use this link to choose a new password. It works once, for one hour:\n\n${url.href}\n\n` +
        "If you did not ask for this, ignore this email. Your password stays the same.\n",
    };
  },
  async verify(userId: string, { redis }: AccountEmailOptions) {
    const code = await createEmailCodes(redis).issue(userId);
    return {
      secret: code,
      subject: "Your OutreachIQ confirmation code",
      text:
        `Enter this code in OutreachIQ to confirm your email address. It works for one hour:\n\n${code}\n\n` +
        "If you did not create an account, ignore this email and do not share the code with anyone.\n",
    };
  },
};

/**
 * The secret is made here and not in the API, so it is never in a job. Every
 * attempt gets a new one and therefore a new idempotency key.
 */
export async function sendAccountEmail(
  kind: keyof typeof emails,
  userId: string,
  options: AccountEmailOptions
): Promise<DirectEmailResult> {
  const { prisma, provider, log, logSecrets, signal } = options;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) return { outcome: "skipped" };

  const { secret, subject, text } = await emails[kind](userId, options);
  if (logSecrets) log.info("development_secret", { kind, secret });
  const id = `${kind}-${randomUUID()}`;
  try {
    await provider.send({
      to: user.email,
      subject,
      text,
      headers: {},
      tags: { delivery_id: id, user_id: userId },
      idempotencyKey: id,
      signal,
    });
  } catch (error) {
    log.warn("account_email_error", { kind, provider: provider.name, ...errorFields(error) });
    if (error instanceof EmailRejectedError) return { outcome: "failed" };
    throw error;
  }
  return { outcome: "accepted" };
}
