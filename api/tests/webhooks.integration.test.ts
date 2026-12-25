import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { useTestApi } from "./testApi";
import { postEvent } from "./webhookEvent";

const api = useTestApi();
const { app, prisma, signIn } = api;
type Status = "PROCESSING" | "ACCEPTED" | "DELIVERED" | "BOUNCED" | "UNKNOWN" | "PENDING";

async function delivery(status: Status, providerMessageId: string | null = "m1") {
  const ann = await signIn();
  const campaignId = await ann.addCampaign();
  const recipientId = await ann.addRecipient("bo");
  const { id } = await prisma.emailDelivery.create({
    data: { campaignId, recipientId, email: "bo@example.com", status, providerMessageId },
  });
  return {
    ann,
    campaignId,
    target: { deliveryId: id, userId: ann.id, email: "bo@example.com" },
    read: () => prisma.emailDelivery.findUniqueOrThrow({ where: { id } }),
    suppressions: async () => (await prisma.suppression.findMany()).map((row) => [row.email, row.reason]),
  };
}
const permanent = { data: { bounce: { type: "Permanent", message: "No such user" } } };
const temporary = { data: { bounce: { type: "Transient", message: "Mailbox full" } } };

describe("signatures", () => {
  it("refuses a wrong secret, a changed body, an old message and a missing signature", async () => {
    const { target, read } = await delivery("ACCEPTED");
    const tampered = await postEvent(app, "email.delivered", target).send(" ");
    const responses = [
      await postEvent(app, "email.delivered", target, { secret: "whsec_b3RoZXItc2VjcmV0" }),
      await postEvent(app, "email.delivered", target, { sentAt: new Date(Date.now() - 10 * 60_000) }),
      await request(app).post("/api/webhooks/resend").send({ type: "email.delivered" }),
      await request(app).post("/api/webhooks/resend"),
      tampered,
    ];
    for (const response of responses) {
      expect([response.status, response.body.error?.code]).toEqual([400, "INVALID_SIGNATURE"]);
    }
    expect((await read()).status).toBe("ACCEPTED");
  });

  it("has no webhook route without a secret", async () => {
    const without = createApp({ ...api, config: { ...api.config, RESEND_WEBHOOK_SECRET: undefined } });
    expect((await request(without).post("/api/webhooks/resend").send({})).status).toBe(404);
  });
});

describe("events", () => {
  it.each([
    ["ACCEPTED", "email.delivered", {}, "DELIVERED"],
    ["UNKNOWN", "email.delivered", {}, "DELIVERED"],
    ["ACCEPTED", "email.bounced", permanent, "BOUNCED"],
    ["DELIVERED", "email.bounced", permanent, "BOUNCED"],
    ["ACCEPTED", "email.failed", { data: { failed: { reason: "quota" } } }, "FAILED"],
    ["ACCEPTED", "email.suppressed", {}, "SUPPRESSED"],
    // Late or unrelated events change nothing.
    ["BOUNCED", "email.delivered", {}, "BOUNCED"],
    ["DELIVERED", "email.failed", {}, "DELIVERED"],
    ["ACCEPTED", "email.opened", {}, "ACCEPTED"],
    ["DELIVERED", "email.complained", {}, "DELIVERED"],
  ] as const)("%s after %s", async (before, type, options, after) => {
    const { target, read } = await delivery(before);
    expect((await postEvent(app, type, target, options)).status).toBe(204);
    expect((await read()).status).toBe(after);
  });

  it("applies an event that arrives before the worker saved the message ID", async () => {
    const { target, read } = await delivery("PROCESSING", null);
    await postEvent(app, "email.delivered", target);
    expect(await read()).toMatchObject({ status: "DELIVERED", providerMessageId: "m1" });
  });

  it("ignores an old event about a message that is being sent again", async () => {
    const { target, read } = await delivery("PENDING", "m2");
    await postEvent(app, "email.delivered", target);
    expect((await read()).status).toBe("PENDING");
  });

  it("stores a repeated event once, also when the copies arrive together", async () => {
    const { target } = await delivery("ACCEPTED");
    const responses = await Promise.all([1, 2, 3].map(() => postEvent(app, "email.delivered", target, { id: "evt" })));
    expect(responses.map((response) => response.status)).toEqual([204, 204, 204]);
    expect(await prisma.deliveryEvent.count()).toBe(1);
  });

  it("blocks the address after a complaint or a permanent bounce, not a temporary one", async () => {
    const { target, suppressions } = await delivery("ACCEPTED");
    await postEvent(app, "email.bounced", target, temporary);
    expect(await suppressions()).toEqual([]);
    await postEvent(app, "email.bounced", target, permanent);
    expect(await suppressions()).toEqual([["bo@example.com", "BOUNCED"]]);
  });

  it("still records a complaint after the campaign and recipient were deleted", async () => {
    const { target, suppressions } = await delivery("DELIVERED");
    await prisma.campaign.deleteMany();
    await prisma.recipient.deleteMany();
    expect((await postEvent(app, "email.complained", target)).status).toBe(204);
    expect(await suppressions()).toEqual([["bo@example.com", "COMPLAINED"]]);
  });

  it("ignores events about other emails and deleted accounts", async () => {
    const { target } = await delivery("ACCEPTED");
    expect((await postEvent(app, "email.delivered", target, { data: { tags: undefined } })).status).toBe(204);
    await prisma.user.deleteMany();
    expect((await postEvent(app, "email.complained", target)).status).toBe(204);
  });

  it("makes a late failure retryable from the dead-letter list", async () => {
    const { ann, target, read } = await delivery("ACCEPTED");
    await postEvent(app, "email.failed", target, { data: { failed: { reason: "quota" } } });
    expect((await ann.get("/dead-letters")).body.data[0]).toMatchObject({ status: "FAILED", lastError: "quota" });
    expect((await ann.post(`/dead-letters/${target.deliveryId}/retry`)).status).toBe(202);
    expect((await read()).providerMessageId).toBe("m1");
  });
});

it("counts deliveries for one campaign and for the user, without other users' data", async () => {
  const { ann, campaignId } = await delivery("DELIVERED");
  const bob = await signIn("bob@example.com");
  const stats = {
    total: 1, pending: 0, queued: 0, processing: 0, accepted: 0, delivered: 1, bounced: 0, failed: 0, suppressed: 0, unknown: 0, cancelled: 0,
  };
  const today = { used: 0, limit: 100_000 };
  expect((await ann.get(`/campaigns/${campaignId}/analytics`)).body).toEqual(stats);
  expect((await ann.get("/analytics/overview")).body).toEqual({ campaigns: 1, recipients: 1, deliveries: stats, today });
  expect((await bob.get("/analytics/overview")).body).toEqual({
    campaigns: 0, recipients: 0, deliveries: { ...stats, total: 0, delivered: 0 }, today,
  });
});
