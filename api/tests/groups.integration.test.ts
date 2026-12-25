import { expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { prisma, signIn } = useTestApi();

async function setup() {
  const ann = await signIn("ann@example.com");
  const { id } = (await ann.post("/groups", { name: " Customers " })).body;
  const recipientIds = [await ann.addRecipient("bo"), await ann.addRecipient("cy")];
  return { ann, id, recipientIds };
}

it("creates, renames, lists and deletes groups, but keeps the people", async () => {
  const { ann, id, recipientIds } = await setup();
  expect((await ann.post("/groups", { name: "Customers" })).body.error.code).toBe("GROUP_EXISTS");
  const leads = (await ann.post("/groups", { name: "Leads" })).body;
  expect((await ann.patch(`/groups/${leads.id}`, { name: "Customers" })).body.error.code).toBe("GROUP_EXISTS");
  expect((await ann.patch(`/groups/${leads.id}`, { name: "A leads" })).body.name).toBe("A leads");

  expect((await ann.post(`/groups/${id}/recipients`, { recipientIds })).body).toEqual({ added: 2 });
  expect((await ann.post(`/groups/${id}/recipients`, { recipientIds })).body).toEqual({ added: 0 });
  expect((await ann.get("/groups")).body.data).toEqual([
    { id: leads.id, name: "A leads", recipientCount: 0 }, { id, name: "Customers", recipientCount: 2 },
  ]);
  expect((await ann.get(`/recipients/${recipientIds[0]}`)).body.groups).toEqual([{ id, name: "Customers" }]);

  expect((await ann.delete(`/groups/${id}`)).status).toBe(204);
  expect((await ann.get("/recipients")).body.pagination.total).toBe(2);
  expect((await ann.post("/groups", { name: " " })).status).toBe(400);
});

it("filters recipients by group and takes several people out at once", async () => {
  const { ann, id, recipientIds } = await setup();
  await ann.addRecipient("di");
  await ann.post(`/groups/${id}/recipients`, { recipientIds });
  const names = async (query: string) =>
    (await ann.get(`/recipients?${query}`)).body.data.map((row: { name: string }) => row.name).sort();
  expect(await names(`groupId=${id}`)).toEqual(["bo", "cy"]);
  expect(await names(`groupId=${id}&search=cy`)).toEqual(["cy"]);
  expect(await names("groupId=")).toHaveLength(3);
  const query = recipientIds.map((recipientId) => `recipientId=${recipientId}`).join("&");
  expect((await ann.delete(`/groups/${id}/recipients?${query}`)).status).toBe(204);
  expect(await names(`groupId=${id}`)).toEqual([]);
});

it("imports into a group, including people who were already there", async () => {
  const { ann, id } = await setup();
  const recipients = [{ name: "Bo", email: "BO@example.com" }, { name: "Ed", email: "ed@example.com" }];
  expect((await ann.post("/recipients/import", { recipients, groupId: id })).body).toEqual({ added: 1, skipped: 1 });
  expect((await ann.get(`/recipients?groupId=${id}`)).body.pagination.total).toBe(2);
  const missing = await ann.post("/recipients/import", { recipients: [{ name: "F", email: "f@example.com" }], groupId: "gone" });
  expect(missing.status).toBe(404);
  expect((await ann.get("/recipients?search=f@example.com")).body.pagination.total).toBe(0);
});

it("adds a whole group to a draft, without people who opted out", async () => {
  const { ann, id, recipientIds } = await setup();
  await ann.post(`/groups/${id}/recipients`, { recipientIds });
  await prisma.suppression.create({ data: { userId: ann.id, email: "cy@example.com", reason: "UNSUBSCRIBED" } });
  const campaign = await ann.addCampaign();
  const add = () => ann.post(`/campaigns/${campaign}/groups`, { groupId: id });
  expect((await add()).body).toEqual({ added: 1, optedOut: 1 });
  expect((await add()).body).toEqual({ added: 0, optedOut: 1 });
  expect((await ann.get(`/campaigns/${campaign}/recipients`)).body.data.map((row: { name: string }) => row.name)).toEqual(["bo"]);
  await ann.post(`/campaigns/${campaign}/launch`);
  expect((await add()).body.error.code).toBe("CAMPAIGN_NOT_DRAFT");
});

it("never touches another user's groups or recipients", async () => {
  const { ann, id, recipientIds } = await setup();
  const bob = await signIn("bob@example.com");
  const theirs = await bob.addRecipient("zed");
  const campaign = await bob.addCampaign();
  await ann.post(`/groups/${id}/recipients`, { recipientIds });
  for (const response of [
    await bob.patch(`/groups/${id}`, { name: "x" }),
    await bob.delete(`/groups/${id}`),
    await bob.post(`/groups/${id}/recipients`, { recipientIds: [theirs] }),
    await bob.delete(`/groups/${id}/recipients?recipientId=${recipientIds[0]}`),
    await bob.post(`/campaigns/${campaign}/groups`, { groupId: id }),
    await bob.post("/recipients/import", { recipients: [{ name: "F", email: "f@example.com" }], groupId: id }),
    await ann.post(`/groups/${id}/recipients`, { recipientIds: [theirs] }),
  ]) {
    expect(response.status).toBe(404);
  }
  expect((await bob.get(`/recipients?groupId=${id}`)).body.data).toEqual([]);
  expect((await bob.get("/groups")).body.data).toEqual([]);
  expect((await ann.get("/groups")).body.data[0].recipientCount).toBe(2);
});
