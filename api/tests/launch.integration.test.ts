import { dispatchPending } from "@outreachiq/shared/dispatch";
import type { EmailQueue } from "@outreachiq/shared/queue";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { createTokenService } from "../src/services/token.service";
import { useTestApi } from "./testApi";

const api = useTestApi();
const { prisma, queue, signIn } = api;

async function draftWith(names: string[]) {
  const ann = await signIn();
  const id = await ann.addCampaign();
  const recipientIds = await Promise.all(names.map(ann.addRecipient));
  await ann.post(`/campaigns/${id}/recipients`, { recipientIds });
  return { ann, id, launch: () => ann.post(`/campaigns/${id}/launch`) };
}
const statuses = async () => (await prisma.emailDelivery.findMany()).map((delivery) => delivery.status);

describe("launching a campaign", () => {
  it("saves one delivery per recipient and queues jobs that contain only IDs", async () => {
    const { ann, id, launch } = await draftWith(["bo", "cy"]);
    const response = await launch();
    expect(response.status).toBe(202);
    expect(response.body).toEqual({ campaignId: id, status: "QUEUED", deliveries: 2, suppressed: 0 });

    await expect.poll(statuses).toEqual(["QUEUED", "QUEUED"]);
    const deliveries = await prisma.emailDelivery.findMany();
    const jobs = await queue.getWaiting();
    expect(jobs.map((job) => job.id).sort()).toEqual(deliveries.map((delivery) => delivery.id).sort());
    for (const job of jobs) expect(job.data).toEqual({ deliveryId: job.id, campaignId: id });

    const campaign = (await ann.get(`/campaigns/${id}`)).body;
    expect(campaign).toMatchObject({ status: "QUEUED", deliveries: { total: 2, queued: 2 } });
    for (const time of [new Date(campaign.launchedAt), deliveries[0]!.createdAt]) {
      expect(Math.abs(Date.now() - time.getTime())).toBeLessThan(10_000);
    }
  });

  it("lets only one of five simultaneous launches win", async () => {
    const { launch } = await draftWith(["bo", "cy"]);
    const results = await Promise.all([1, 2, 3, 4, 5].map(launch));
    expect(results.map((result) => result.status).sort()).toEqual([202, 409, 409, 409, 409]);
    expect(results.find((result) => result.status === 409)!.body.error.code).toBe("CAMPAIGN_NOT_DRAFT");
    await expect.poll(statuses).toEqual(["QUEUED", "QUEUED"]);
    expect(await queue.getWaitingCount()).toBe(2);
  });

  it("leaves out recipients who opted out after they were added", async () => {
    const { ann, launch } = await draftWith(["bo", "cy"]);
    await prisma.suppression.create({ data: { userId: ann.id, email: "cy@example.com", reason: "UNSUBSCRIBED" } });
    expect((await launch()).body).toMatchObject({ deliveries: 1, suppressed: 1 });
    expect((await prisma.emailDelivery.findMany()).map((delivery) => delivery.email)).toEqual(["bo@example.com"]);
  });

  it("changes nothing when there is nobody to send to", async () => {
    const { ann, id, launch } = await draftWith(["bo"]);
    await prisma.suppression.create({ data: { userId: ann.id, email: "bo@example.com", reason: "BOUNCED" } });
    const empty = await ann.addCampaign();
    for (const response of [await launch(), await ann.post(`/campaigns/${empty}/launch`)]) {
      expect([response.status, response.body.error.code]).toEqual([409, "NO_ELIGIBLE_RECIPIENTS"]);
    }
    expect((await ann.get(`/campaigns/${id}`)).body).toMatchObject({ status: "DRAFT", launchedAt: null });
    expect(await prisma.emailDelivery.count()).toBe(0);
  });
});

describe("when the queue fails right after the launch was saved", () => {
  it.each([
    ["Redis is unreachable", () => Promise.reject(new Error("connection lost"))],
    ["Redis refuses single jobs, which Bull does not report", async () => [{ id: undefined }]],
  ])("%s: the deliveries stay PENDING and can be queued later", async (_name, addBulk) => {
    const { id } = await draftWith(["bo"]);
    const app = createApp({ ...api, queue: { addBulk } as unknown as EmailQueue });
    const { userId } = await prisma.campaign.findUniqueOrThrow({ where: { id } });
    const token = createTokenService({ redis: api.redis, secret: api.config.JWT_SECRET, ttlMinutes: 5 }).issue(userId);

    const response = await request(app).post(`/api/campaigns/${id}/launch`).set("Authorization", `Bearer ${token}`);
    expect(response.status).toBe(202);
    await expect.poll(() => api.lines.some((line) => line.includes("dispatch_failed"))).toBe(true);
    expect(await statuses()).toEqual(["PENDING"]);

    // Two recoveries at once, as with two workers, still create one job.
    await Promise.all([dispatchPending(api), dispatchPending(api)]);
    expect(await statuses()).toEqual(["QUEUED"]);
    expect(await queue.getWaitingCount()).toBe(1);
  });
});

it("queues a large campaign in batches", async () => {
  const ann = await signIn();
  const id = await ann.addCampaign();
  const total = 1_200;
  await prisma.recipient.createMany({
    data: Array.from({ length: total }, (_, i) => ({ id: `r${i}`, userId: ann.id, name: "R", email: `r${i}@example.com` })),
  });
  await prisma.campaignRecipient.createMany({
    data: Array.from({ length: total }, (_, i) => ({ campaignId: id, recipientId: `r${i}` })),
  });
  const addBulk = vi.spyOn(queue, "addBulk");
  try {
    expect((await ann.post(`/campaigns/${id}/launch`)).body.deliveries).toBe(total);
    await expect.poll(() => prisma.emailDelivery.count({ where: { status: "QUEUED" } }), { timeout: 10_000 }).toBe(total);
    expect(addBulk.mock.calls.map(([jobs]) => jobs.length)).toEqual([500, 500, 200]);
    expect(await queue.getWaitingCount()).toBe(total);
  } finally {
    addBulk.mockRestore();
  }
});
