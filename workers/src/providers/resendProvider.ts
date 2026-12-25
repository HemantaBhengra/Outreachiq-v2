import { Resend } from "resend";
import { type EmailProvider, EmailRejectedError } from "./emailProvider";

interface ResendProviderOptions {
  apiKey: string;
  from: string;
}

/** The request itself is wrong, so sending it again gives the same answer. */
const isPermanent = (name: string, status: number | null) =>
  status === 400 || status === 422 || name === "invalid_idempotent_request";

export function createResendProvider({ apiKey, from }: ResendProviderOptions): EmailProvider {
  const resend = new Resend(apiKey);
  return {
    name: "resend",
    idempotencyWindowMs: 24 * 60 * 60 * 1_000,
    async send({ to, replyTo, subject, text, headers, tags, idempotencyKey, signal }) {
      const { data, error } = await resend.emails.send(
        {
          from,
          to,
          replyTo,
          subject,
          text,
          headers,
          tags: Object.entries(tags).map(([name, value]) => ({ name, value })),
        },
        { idempotencyKey, signal }
      );
      if (data) return { messageId: data.id };

      // The message is logged and can contain an address.
      const reason = error.message.replace(/\S+@\S+/g, "[address]");
      const message = `Resend: ${error.name} (${error.statusCode ?? "no response"}): ${reason}`;
      throw isPermanent(error.name, error.statusCode) ? new EmailRejectedError(message) : new Error(message);
    },
  };
}
