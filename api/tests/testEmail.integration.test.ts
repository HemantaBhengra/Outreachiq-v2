import type { EmailQueue } from "@outreachiq/shared/queue";
import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "../src/app";
import { useTestApi } from "./testApi";

const api = useTestApi();
const { prisma, queue, signIn } = api;

it("queues a test for the author, with IDs only and in front of campaign emails", async () => {
  const ann = await signIn();
  const id = await ann.addCampaign();
  await ann.post(`/campaigns/${id}/recipients`, { recipientIds: [await ann.addRecipient("bo")] });
  const other = await ann.addCampaign();
  await ann.post(`/campaigns/${id}/launch`);
  await expect.poll(() => queue.getWaitingCount()).toBe(1);

  const result = await ann.post(`/campaigns/${other}/test`);
  expect([result.status, result.body]).toEqual([202, { email: "ann@example.com" }]);
  const client = queue.client;
  const next = await client.lindex(queue.toKey("wait"), -1);
  expect((await queue.getJob(next!))?.data).toEqual({ testCampaignId: other, userId: ann.id });
  expect(await prisma.emailDelivery.count()).toBe(1);
});

it("refuses a foreign or launched campaign and an address that opted out", async () => {
  const ann = await signIn("ann@example.com");
  const bob = await signIn("bob@example.com");
  const id = await ann.addCampaign();
  expect((await bob.post(`/campaigns/${id}/test`)).status).toBe(404);
  await prisma.campaign.update({ where: { id }, data: { status: "COMPLETED" } });
  expect((await ann.post(`/campaigns/${id}/test`)).body.error.code).toBe("CAMPAIGN_NOT_DRAFT");
  await prisma.suppression.create({ data: { userId: ann.id, email: "ann@example.com", reason: "UNSUBSCRIBED" } });
  const draft = await ann.addCampaign();
  expect((await ann.post(`/campaigns/${draft}/test`)).body.error.code).toBe("RECIPIENT_SUPPRESSED");
  expect(await queue.getWaitingCount()).toBe(0);
});

it("allows ten tests an hour for each user", async () => {
  const ann = await signIn("ann@example.com");
  const bob = await signIn("bob@example.com");
  const id = await ann.addCampaign();
  const statuses = [];
  for (let i = 0; i < 11; i += 1) statuses.push((await ann.post(`/campaigns/${id}/test`)).status);
  expect(statuses).toEqual([...Array(10).fill(202), 429]);
  expect((await bob.post(`/campaigns/${await bob.addCampaign()}/test`)).status).toBe(202);
});

it("answers 503 when the queue is down", async () => {
  const add = async () => Promise.reject(new Error("down"));
  const app = createApp({ ...api, queue: { add } as unknown as EmailQueue });
  const { id, token } = await api.register();
  await prisma.user.update({ where: { id }, data: { emailVerifiedAt: new Date() } });
  const auth = { Authorization: `Bearer ${token}` };
  const campaign = { name: "n", subject: "s", body: "b" };
  const { body } = await request(app).post("/api/campaigns").set(auth).send(campaign);
  expect((await request(app).post(`/api/campaigns/${body.id}/test`).set(auth)).status).toBe(503);
});

it("refuses a mistyped placeholder when a campaign is saved", async () => {
  const ann = await signIn();
  const campaign = { name: "n", subject: "Hi {{first_name}}", body: "{{name}}" };
  expect((await ann.post("/campaigns", campaign)).status).toBe(201);
  const wrong = await ann.post("/campaigns", { ...campaign, body: "{{nmae}}" });
  expect([wrong.status, wrong.body.error.details[0].field]).toEqual([400, "body"]);
});
