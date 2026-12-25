import { expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { prisma, queue, signIn } = useTestApi();

async function campaignWith(status: "FAILED" | "UNKNOWN" | "ACCEPTED") {
  const ann = await signIn("ann@example.com");
  const campaignId = await ann.addCampaign();
  const recipientId = await ann.addRecipient("bo");
  await prisma.campaign.update({ where: { id: campaignId }, data: { status: "COMPLETED", completedAt: new Date() } });
  const { id } = await prisma.emailDelivery.create({
    data: {
      campaignId, recipientId, email: "bo@example.com", status, attemptCount: 3, lastError: "busy", failedAt: new Date(),
    },
  });
  return { ann, campaignId, id, retry: () => ann.post(`/dead-letters/${id}/retry`) };
}

it("lists only the user's own dead letters", async () => {
  const { ann, campaignId, id } = await campaignWith("FAILED");
  const { body } = await ann.get("/dead-letters");
  expect(body).toEqual({
    data: [{
      id, campaignId, campaignName: "Launch", recipientEmail: "bo@example.com", status: "FAILED",
      attemptCount: 3, lastError: "busy", failedAt: expect.any(String),
    }],
    pagination: { page: 1, pageSize: 20, total: 1 },
  });
  const bob = await signIn("bob@example.com");
  expect((await bob.get("/dead-letters")).body.pagination.total).toBe(0);
  expect((await bob.post(`/dead-letters/${id}/retry`)).status).toBe(404);
});

it.each(["FAILED", "UNKNOWN"] as const)("retries a %s delivery once, with all its attempts", async (status) => {
  const { ann, campaignId, id, retry } = await campaignWith(status);
  const results = await Promise.all([retry(), retry(), retry()]);
  expect(results.map((result) => result.status).sort()).toEqual([202, 409, 409]);
  const read = () => prisma.emailDelivery.findUniqueOrThrow({ where: { id } });
  await expect.poll(async () => (await read()).status).toBe("QUEUED");
  expect(await read()).toMatchObject({ attemptCount: 0, lastError: null, failedAt: null });
  expect((await queue.getWaiting()).map((job) => [job.id, job.opts.attempts])).toEqual([[id, 3]]);
  expect((await ann.get(`/campaigns/${campaignId}`)).body).toMatchObject({ status: "PROCESSING", completedAt: null });
  expect((await ann.get("/dead-letters")).body.data).toEqual([]);
});

it("refuses to retry a delivery that did not fail", async () => {
  const { retry } = await campaignWith("ACCEPTED");
  const response = await retry();
  expect([response.status, response.body.error.code]).toEqual([409, "DELIVERY_NOT_FAILED"]);
});
