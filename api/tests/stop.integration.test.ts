import { expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { prisma, signIn } = useTestApi();

async function launched(names: string[]) {
  const ann = await signIn("ann@example.com");
  const id = await ann.addCampaign();
  await ann.post(`/campaigns/${id}/recipients`, { recipientIds: await Promise.all(names.map(ann.addRecipient)) });
  await ann.post(`/campaigns/${id}/launch`);
  await expect.poll(() => prisma.emailDelivery.count({ where: { status: "QUEUED" } })).toBe(names.length);
  return { ann, id, stop: () => ann.post(`/campaigns/${id}/stop`), used: async () => (await ann.get("/analytics/overview")).body.today.used };
}

it("cancels what is waiting, leaves the rest, and gives the unsent emails back", async () => {
  const { ann, id, stop, used } = await launched(["a", "b", "c", "d"]);
  const set = (name: string, status: "ACCEPTED" | "PROCESSING") =>
    prisma.emailDelivery.updateMany({ where: { email: `${name}@example.com` }, data: { status } });
  await set("a", "ACCEPTED");
  await set("b", "PROCESSING");
  expect(await used()).toBe(4);
  const response = await stop();
  expect([response.status, response.body]).toEqual([200, { cancelled: 2 }]);
  expect((await ann.get(`/campaigns/${id}`)).body).toMatchObject({
    status: "STOPPED", completedAt: expect.any(String), deliveries: { total: 4, accepted: 1, processing: 1, cancelled: 2, queued: 0 },
  });
  expect(await used()).toBe(2);
  expect((await ann.get("/campaigns?status=STOPPED")).body.pagination.total).toBe(1);
});

it("stops once, and only a campaign that is being sent", async () => {
  const { ann, stop, used } = await launched(["a", "b"]);
  const results = await Promise.all([stop(), stop(), stop()]);
  expect(results.map((result) => result.status).sort()).toEqual([200, 409, 409]);
  expect(await used()).toBe(0);
  const draft = await ann.post(`/campaigns/${await ann.addCampaign()}/stop`);
  expect(draft.body.error.code).toBe("CAMPAIGN_NOT_ACTIVE");
});

it("refuses other users, refuses retries afterwards, and can be deleted", async () => {
  const { ann, id, stop } = await launched(["a"]);
  const bob = await signIn("bob@example.com");
  expect((await bob.post(`/campaigns/${id}/stop`)).status).toBe(404);
  const failed = await prisma.emailDelivery.create({ data: { campaignId: id, email: "f@example.com", status: "FAILED" } });
  await stop();
  expect((await ann.post(`/dead-letters/${failed.id}/retry`)).body.error.code).toBe("CAMPAIGN_STOPPED");
  expect((await ann.delete(`/campaigns/${id}`)).status).toBe(204);
});
