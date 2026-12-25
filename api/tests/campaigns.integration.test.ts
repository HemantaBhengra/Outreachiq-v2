import { describe, expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { prisma, signIn } = useTestApi();
type Status = "DRAFT" | "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";
const setStatus = (id: string, status: Status) => prisma.campaign.update({ where: { id }, data: { status } });

describe("campaigns", () => {
  it("creates a draft, edits it and deletes it", async () => {
    const ann = await signIn();
    const created = await ann.post("/campaigns", { name: "Launch", subject: "Hello", body: "Hi\nthere" });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      name: "Launch", subject: "Hello", body: "Hi\nthere", status: "DRAFT",
      recipientCount: 0, deliveries: { total: 0, accepted: 0 }, launchedAt: null, completedAt: null,
    });
    expect(created.body).not.toHaveProperty("userId");
    const path = `/campaigns/${created.body.id}`;
    expect((await ann.get(path)).body).toEqual(created.body);
    expect((await ann.patch(path, { subject: "New" })).body).toMatchObject({ subject: "New", name: "Launch" });
    expect((await ann.delete(path)).status).toBe(204);
    expect((await ann.get(path)).status).toBe(404);
  });

  it("does not let a client set the status", async () => {
    const ann = await signIn();
    const id = await ann.addCampaign();
    for (const body of [{ status: "COMPLETED" }, { name: "New", status: "COMPLETED" }]) {
      expect((await ann.patch(`/campaigns/${id}`, body)).status).toBe(400);
    }
    expect((await ann.get(`/campaigns/${id}`)).body).toMatchObject({ status: "DRAFT", name: "Launch" });
  });

  it.each([
    ["a line break in the subject", { subject: "Hi\r\nBcc: x@example.com" }],
    ["an empty body", { body: " \n " }],
    ["a NUL character in the body", { body: "a\u0000b" }],
    ["a missing name", { name: undefined }],
  ])("rejects %s", async (_name, change) => {
    const ann = await signIn();
    const body = { name: "Launch", subject: "Hello", body: "Hi", ...change };
    expect((await ann.post("/campaigns", body)).status).toBe(400);
  });

  it.each(["QUEUED", "PROCESSING", "COMPLETED", "FAILED"] as const)(
    "locks the content and recipients once the campaign is %s",
    async (status) => {
      const ann = await signIn();
      const id = await ann.addCampaign();
      const recipient = await ann.addRecipient("bo");
      await setStatus(id, status);
      const members = `/campaigns/${id}/recipients`;
      for (const response of [
        await ann.patch(`/campaigns/${id}`, { name: "New" }),
        await ann.post(members, { recipientIds: [recipient] }),
        await ann.delete(`${members}?recipientId=${recipient}`),
      ]) {
        expect([response.status, response.body.error?.code]).toEqual([409, "CAMPAIGN_NOT_DRAFT"]);
      }
      const remove = await ann.delete(`/campaigns/${id}`);
      const active = status === "QUEUED" || status === "PROCESSING";
      expect(remove.status).toBe(active ? 409 : 204);
      if (active) expect(remove.body.error.code).toBe("CAMPAIGN_ACTIVE");
    }
  );

  it("lists campaigns newest first with their own counts, without bodies", async () => {
    const ann = await signIn();
    const first = await ann.addCampaign("First");
    const second = await ann.addCampaign("Second");
    const recipientIds = [await ann.addRecipient("bo"), await ann.addRecipient("cy")];
    await ann.post(`/campaigns/${first}/recipients`, { recipientIds });
    await prisma.emailDelivery.createMany({
      data: [
        { campaignId: first, recipientId: recipientIds[0], email: "bo@example.com", status: "ACCEPTED" },
        { campaignId: first, recipientId: recipientIds[1], email: "cy@example.com", status: "FAILED" },
        { campaignId: second, recipientId: recipientIds[0], email: "bo@example.com", status: "ACCEPTED" },
      ],
    });
    await setStatus(first, "COMPLETED");

    const { body } = await ann.get("/campaigns");
    expect(body.data.map((row: { name: string }) => row.name)).toEqual(["Second", "First"]);
    expect(body.data[1]).toMatchObject({
      recipientCount: 2,
      deliveries: { total: 2, accepted: 1, failed: 1, pending: 0 },
    });
    expect(body.data[0]).toMatchObject({ recipientCount: 0, deliveries: { total: 1, accepted: 1 } });
    expect(body.data[0]).not.toHaveProperty("body");

    const drafts = (await ann.get("/campaigns?status=DRAFT")).body;
    expect([drafts.pagination.total, drafts.data[0].id]).toEqual([1, second]);
    expect((await ann.get("/campaigns?status=nope")).status).toBe(400);
  });
});

describe("campaign recipients", () => {
  it("adds each recipient once and removes them", async () => {
    const ann = await signIn();
    const path = `/campaigns/${await ann.addCampaign()}/recipients`;
    const [bo, cy, di] = [await ann.addRecipient("bo"), await ann.addRecipient("cy"), await ann.addRecipient("di")];
    expect((await ann.post(path, { recipientIds: [bo, bo] })).body).toEqual({ added: 1 });
    expect((await ann.post(path, { recipientIds: [bo, cy, di] })).body).toEqual({ added: 2 });
    expect((await ann.get(path)).body.pagination.total).toBe(3);

    expect((await ann.delete(`${path}?recipientId=${bo}`)).status).toBe(204);
    expect((await ann.delete(`${path}?recipientId=${bo}&recipientId=${cy}`)).status).toBe(204);
    const left = (await ann.get(path)).body;
    expect(left.data.map((row: { id: string }) => row.id)).toEqual([di]);
    expect((await ann.delete(path)).status).toBe(400);
  });

  it("adds nobody when one of the recipients has opted out", async () => {
    const ann = await signIn();
    const path = `/campaigns/${await ann.addCampaign()}/recipients`;
    const recipientIds = [await ann.addRecipient("bo"), await ann.addRecipient("cy")];
    await prisma.suppression.create({ data: { userId: ann.id, email: "cy@example.com", reason: "COMPLAINED" } });
    const response = await ann.post(path, { recipientIds });
    expect(response.status).toBe(409);
    expect(response.body.error).toMatchObject({
      code: "RECIPIENT_SUPPRESSED",
      details: { recipientIds: [recipientIds[1]] },
    });
    expect((await ann.get(path)).body.pagination.total).toBe(0);
  });

  it("makes a membership change wait for a launch in progress, then refuses it", async () => {
    const ann = await signIn();
    const id = await ann.addCampaign();
    const recipientIds = [await ann.addRecipient("bo")];
    const order: string[] = [];
    let request: Promise<{ status: number }>;
    await prisma.$transaction(async (tx) => {
      await tx.campaign.update({ where: { id }, data: { status: "QUEUED" } });
      request = Promise.resolve(ann.post(`/campaigns/${id}/recipients`, { recipientIds })).then((response) => {
        order.push("request answered");
        return response;
      });
      await new Promise((resolve) => setTimeout(resolve, 500));
      order.push("launch committed");
    });
    expect((await request!).status).toBe(409);
    expect(order).toEqual(["launch committed", "request answered"]);
    expect(await prisma.campaignRecipient.count()).toBe(0);
  });
});

describe("access", () => {
  it("hides one user's records from another on every route", async () => {
    const ann = await signIn("ann@example.com");
    const bob = await signIn("bob@example.com");
    const campaign = await ann.addCampaign();
    const recipient = await ann.addRecipient("bo");
    await ann.post(`/campaigns/${campaign}/recipients`, { recipientIds: [recipient] });
    const before = [(await ann.get(`/campaigns/${campaign}`)).body, (await ann.get(`/recipients/${recipient}`)).body];

    const members = `/campaigns/${campaign}/recipients`;
    const own = await bob.addCampaign();
    const attempts = {
      "read recipient": bob.get(`/recipients/${recipient}`),
      "edit recipient": bob.patch(`/recipients/${recipient}`, { name: "x" }),
      "delete recipient": bob.delete(`/recipients/${recipient}`),
      "read campaign": bob.get(`/campaigns/${campaign}`),
      "edit campaign": bob.patch(`/campaigns/${campaign}`, { name: "x" }),
      "delete campaign": bob.delete(`/campaigns/${campaign}`),
      "read members": bob.get(members),
      "add members": bob.post(members, { recipientIds: [await bob.addRecipient("cy")] }),
      "remove members": bob.delete(`${members}?recipientId=${recipient}`),
      "read analytics": bob.get(`/campaigns/${campaign}/analytics`),
      "launch campaign": bob.post(`/campaigns/${campaign}/launch`),
      "use a foreign recipient": bob.post(`/campaigns/${own}/recipients`, { recipientIds: [recipient] }),
    };
    for (const [name, attempt] of Object.entries(attempts)) {
      const response = await attempt;
      expect([name, response.status, response.body.error?.code]).toEqual([name, 404, "NOT_FOUND"]);
    }
    expect((await bob.get("/campaigns")).body.pagination.total).toBe(1);
    expect((await bob.get("/recipients?search=bo")).body.pagination.total).toBe(0);
    const after = [(await ann.get(`/campaigns/${campaign}`)).body, (await ann.get(`/recipients/${recipient}`)).body];
    expect(after).toEqual(before);
  });
});
