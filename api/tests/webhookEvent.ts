import { randomUUID } from "node:crypto";
import type { Express } from "express";
import { Webhook } from "standardwebhooks";
import request from "supertest";

interface EventOptions {
  id?: string;
  sentAt?: Date;
  secret?: string;
  data?: object;
}

/** Posts an event the way Resend does, signed with the test secret. */
export function postEvent(
  app: Express,
  type: string,
  { deliveryId, userId, email, messageId = "m1" }: { deliveryId: string; userId: string; email: string; messageId?: string },
  { id = randomUUID(), sentAt = new Date(), secret = process.env.RESEND_WEBHOOK_SECRET!, data = {} }: EventOptions = {}
) {
  const body = JSON.stringify({
    type,
    created_at: sentAt.toISOString(),
    data: { email_id: messageId, to: [email], tags: { delivery_id: deliveryId, user_id: userId }, ...data },
  });
  return request(app)
    .post("/api/webhooks/resend")
    .set({
      "content-type": "application/json",
      "svix-id": id,
      "svix-timestamp": String(Math.floor(sentAt.getTime() / 1_000)),
      "svix-signature": new Webhook(secret).sign(id, sentAt, body),
    })
    .send(body);
}
