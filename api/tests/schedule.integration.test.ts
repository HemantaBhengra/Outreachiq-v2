import { expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { signIn } = useTestApi();
const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

async function draft() {
  const ann = await signIn("ann@example.com");
  const id = await ann.addCampaign();
  await ann.post(`/campaigns/${id}/recipients`, { recipientIds: [await ann.addRecipient("bo")] });
  return { ann, id, path: `/campaigns/${id}/schedule` };
}

it("schedules a draft, locks it, and unlocks it when cancelled", async () => {
  const { ann, id, path } = await draft();
  const sendAt = inMinutes(60);
  const scheduled = await ann.post(path, { sendAt });
  expect([scheduled.status, scheduled.body]).toEqual([
    200, expect.objectContaining({ id, status: "SCHEDULED", scheduledAt: sendAt, launchedAt: null }),
  ]);
  for (const refused of [
    await ann.patch(`/campaigns/${id}`, { subject: "New" }),
    await ann.post(`/campaigns/${id}/launch`),
    await ann.post(path, { sendAt }),
  ]) {
    expect([refused.status, refused.body.error.code]).toEqual([409, "CAMPAIGN_NOT_DRAFT"]);
  }
  expect((await ann.get("/campaigns?status=SCHEDULED")).body.pagination.total).toBe(1);

  expect((await ann.delete(path)).body).toMatchObject({ status: "DRAFT", scheduledAt: null });
  expect((await ann.delete(path)).body.error.code).toBe("CAMPAIGN_NOT_SCHEDULED");
  expect((await ann.post(`/campaigns/${id}/launch`)).status).toBe(202);
});

it("refuses a bad time, an empty campaign and another user's campaign", async () => {
  const { ann, path } = await draft();
  for (const sendAt of [inMinutes(-1), inMinutes(366 * 24 * 60), "tomorrow", "2030-01-01T09:00:00"]) {
    expect((await ann.post(path, { sendAt })).status).toBe(400);
  }
  const empty = await ann.addCampaign();
  expect((await ann.post(`/campaigns/${empty}/schedule`, { sendAt: inMinutes(5) })).body.error.code).toBe("NO_ELIGIBLE_RECIPIENTS");
  const bob = await signIn("bob@example.com");
  expect((await bob.post(path, { sendAt: inMinutes(5) })).status).toBe(404);
  expect((await bob.delete(path)).status).toBe(404);
});

it("deletes a scheduled campaign", async () => {
  const { ann, id, path } = await draft();
  await ann.post(path, { sendAt: inMinutes(5) });
  expect((await ann.delete(`/campaigns/${id}`)).status).toBe(204);
});
