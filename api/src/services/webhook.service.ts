import type { Logger } from "@outreachiq/shared/logger";
import { Webhook } from "standardwebhooks";
import { z } from "zod";
import { type DeliveryEventRepository, eventTypes } from "../repositories/deliveryEvent.repository";
import type { SuppressionRepository } from "../repositories/suppression.repository";
import { AppError } from "../utils/errors";

export interface SignedMessage {
  id: string;
  timestamp: string;
  signature: string;
  body: string;
}

/** Only the parts we use. The worker adds the tags to every email it sends. */
const eventSchema = z.object({
  type: z.enum(eventTypes),
  created_at: z.coerce.date(),
  data: z.object({
    email_id: z.string(),
    to: z.array(z.string()).min(1),
    tags: z.object({ delivery_id: z.string(), user_id: z.string() }),
    bounce: z.object({ type: z.string(), message: z.string() }).optional(),
    failed: z.object({ reason: z.string() }).optional(),
    suppressed: z.object({ message: z.string() }).optional(),
  }),
});

interface WebhookServiceOptions {
  secret: string;
  events: DeliveryEventRepository;
  suppressions: SuppressionRepository;
  logger: Logger;
}

export type WebhookService = ReturnType<typeof createWebhookService>;

export function createWebhookService({ secret, events, suppressions, logger }: WebhookServiceOptions) {
  const webhook = new Webhook(secret);

  /** Checks the signature, and refuses messages older than five minutes. */
  const verify = ({ id, timestamp, signature, body }: SignedMessage): unknown => {
    try {
      return webhook.verify(body, {
        "webhook-id": id,
        "webhook-timestamp": timestamp,
        "webhook-signature": signature,
      });
    } catch {
      throw new AppError(400, "INVALID_SIGNATURE", "The webhook signature is not valid");
    }
  };

  return {
    async receive(message: SignedMessage): Promise<void> {
      const parsed = eventSchema.safeParse(verify(message));
      // Another kind of event, or an email this app did not send.
      if (!parsed.success) return;
      const { type, created_at: occurredAt, data } = parsed.data;

      // Done first and without the delivery, so it also works when the
      // campaign was deleted. A temporary bounce, such as a full mailbox, does
      // not block the address.
      const reason =
        type === "email.complained"
          ? "COMPLAINED"
          : type === "email.bounced" && data.bounce?.type === "Permanent"
            ? "BOUNCED"
            : null;
      if (reason) await suppressions.add(data.tags.user_id, data.to[0]!.toLowerCase(), reason);

      const result = await events.record({
        providerEventId: message.id,
        type,
        occurredAt,
        deliveryId: data.tags.delivery_id,
        messageId: data.email_id,
        error: data.bounce?.message ?? data.failed?.reason ?? data.suppressed?.message,
      });
      logger.info("webhook_received", { type, deliveryId: data.tags.delivery_id, result });
    },
  };
}
