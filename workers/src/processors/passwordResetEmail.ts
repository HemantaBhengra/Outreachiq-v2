import { randomUUID } from "node:crypto";
import { errorFields, type Logger } from "@outreachiq/shared/logger";
import { createPasswordResets } from "@outreachiq/shared/passwordReset";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import type { PasswordResetJob } from "@outreachiq/shared/queue";
import type { Redis } from "@outreachiq/shared/redis";
import { type EmailProvider, EmailRejectedError } from "../providers/emailProvider";
import type { DirectEmailResult } from "./testEmail";

interface PasswordResetOptions {
  prisma: PrismaClient;
  redis: Redis;
  provider: EmailProvider;
  log: Logger;
  publicWebUrl: string;
  signal: AbortSignal;
}

/**
 * The link is made here and not in the API, so the secret is never in a job.
 * Every attempt gets a new link and therefore a new idempotency key.
 */
export async function sendPasswordReset(
  { passwordResetUserId: userId }: PasswordResetJob,
  { prisma, redis, provider, log, publicWebUrl, signal }: PasswordResetOptions
): Promise<DirectEmailResult> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) return { outcome: "skipped" };

  const url = new URL("/reset-password", publicWebUrl);
  // Behind the #, so browsers never send it to a server or put it in a log.
  url.hash = `token=${await createPasswordResets(redis).issue(userId)}`;
  const id = `reset-${randomUUID()}`;
  try {
    await provider.send({
      to: user.email,
      subject: "Reset your OutreachIQ password",
      // Without the user's name: anyone can register someone else's address
      // and could use the name to put their own text in this email.
      text:
        `Use this link to choose a new password. It works once, for one hour:\n\n${url.href}\n\n` +
        "If you did not ask for this, ignore this email. Your password stays the same.\n",
      headers: {},
      tags: { delivery_id: id, user_id: userId },
      idempotencyKey: id,
      signal,
    });
  } catch (error) {
    log.warn("password_reset_email_error", { provider: provider.name, ...errorFields(error) });
    if (error instanceof EmailRejectedError) return { outcome: "failed" };
    throw error;
  }
  return { outcome: "accepted" };
}
