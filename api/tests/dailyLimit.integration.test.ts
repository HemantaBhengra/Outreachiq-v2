import { usedToday } from "@outreachiq/shared/dailyLimit";
import { beforeEach, expect, it, vi } from "vitest";

vi.hoisted(() => (process.env.DAILY_EMAIL_LIMIT = "3"));
const { useTestApi } = await import("./testApi");
const { prisma, queue, signIn } = useTestApi();

let ann: Awaited<ReturnType<typeof signIn>>;
beforeEach(async () => {
  ann = await signIn("ann@example.com");
});
const draft = async (...names: string[]) => {
  const id = await ann.addCampaign();
  const recipientIds = await Promise.all(names.map((name) => ann.addRecipient(`${name}-${id}`)));
  await ann.post(`/campaigns/${id}/recipients`, { recipientIds });
  return id;
};

it("refuses a launch over the limit, changes nothing, and still allows a smaller one", async () => {
  const [two, other, one] = [await draft("a", "b"), await draft("a", "b"), await draft("a")];
  expect((await ann.post(`/campaigns/${two}/launch`)).status).toBe(202);
  const refused = await ann.post(`/campaigns/${other}/launch`);
  expect([refused.status, refused.body.error.code]).toEqual([409, "DAILY_LIMIT"]);
  expect(refused.body.error.message).toContain("you have 1 left today");
  expect((await ann.get(`/campaigns/${other}`)).body).toMatchObject({ status: "DRAFT", deliveries: { total: 0 } });
  expect((await ann.post(`/campaigns/${one}/launch`)).status).toBe(202);
  expect((await ann.get("/analytics/overview")).body.today).toEqual({ used: 3, limit: 3 });
});

it("cannot be passed by launching at the same moment or by deleting campaigns", async () => {
  const ids = [await draft("a", "b"), await draft("a", "b"), await draft("a", "b")];
  const results = await Promise.all(ids.map((id) => ann.post(`/campaigns/${id}/launch`)));
  expect(results.map((result) => result.status).sort()).toEqual([202, 409, 409]);
  await prisma.campaign.deleteMany();
  expect((await ann.post(`/campaigns/${await draft("a", "b")}/launch`)).status).toBe(409);
});

it("counts test emails and retries, and each user and day on its own", async () => {
  const id = await draft("a");
  for (let i = 0; i < 3; i += 1) expect((await ann.post(`/campaigns/${id}/test`)).status).toBe(202);
  expect((await ann.post(`/campaigns/${id}/test`)).body.error.code).toBe("DAILY_LIMIT");
  expect(await queue.getWaitingCount()).toBe(3);

  const failed = await prisma.emailDelivery.create({ data: { campaignId: id, email: "a@example.com", status: "FAILED" } });
  expect((await ann.post(`/dead-letters/${failed.id}/retry`)).body.error.code).toBe("DAILY_LIMIT");
  expect((await prisma.emailDelivery.findUniqueOrThrow({ where: { id: failed.id } })).status).toBe("FAILED");

  const bob = await signIn("bob@example.com");
  expect((await bob.post(`/campaigns/${await bob.addCampaign()}/test`)).status).toBe(202);
  await prisma.emailUsage.updateMany({ data: { day: new Date("2020-01-01") } });
  expect(await usedToday(prisma, ann.id)).toBe(0);
  expect((await ann.post(`/dead-letters/${failed.id}/retry`)).status).toBe(202);
});

it("refuses to schedule more than any day allows", async () => {
  const sendAt = new Date(Date.now() + 60_000).toISOString();
  const response = await ann.post(`/campaigns/${await draft("a", "b", "c", "d")}/schedule`, { sendAt });
  expect(response.body.error.code).toBe("DAILY_LIMIT");
});
