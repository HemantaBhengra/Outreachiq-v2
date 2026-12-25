import { createEmailCodes } from "@outreachiq/shared/emailVerification";
import { createPasswordResets } from "@outreachiq/shared/passwordReset";
import request from "supertest";
import { expect, it } from "vitest";
import { useTestApi } from "./testApi";

const api = useTestApi();
const codes = createEmailCodes(api.redis);

async function newUser(email = "ann@example.com") {
  const { id, token } = await api.register(email);
  const post = (path: string, body: object = {}) =>
    request(api.app).post(`/api${path}`).set("Authorization", `Bearer ${token}`).send(body);
  return { id, post, confirm: (code: string) => post("/auth/verification/confirm", { code }) };
}
const verifiedAt = async (id: string) => (await api.prisma.user.findUniqueOrThrow({ where: { id } })).emailVerifiedAt;

it("queues a code at registration and blocks every way of sending until it is confirmed", async () => {
  const { id, post, confirm } = await newUser();
  await expect.poll(async () => (await api.queue.getWaiting()).map((job) => job.data)).toEqual([{ verifyEmailUserId: id }]);
  const campaign = (await post("/campaigns", { name: "n", subject: "s", body: "b" })).body.id;
  const sendAt = new Date(Date.now() + 60_000).toISOString();
  for (const [path, body] of [
    [`/campaigns/${campaign}/launch`], [`/campaigns/${campaign}/test`], [`/campaigns/${campaign}/schedule`, { sendAt }],
    ["/dead-letters/x/retry"],
  ] as const) {
    const response = await post(path, body);
    expect([response.status, response.body.error.code]).toEqual([403, "EMAIL_NOT_VERIFIED"]);
  }
  const code = await codes.issue(id);
  const response = await confirm(` ${code.slice(0, 4)} ${code.slice(4)} `);
  expect([response.status, response.body.emailVerifiedAt]).toEqual([200, expect.any(String)]);
  expect((await post(`/campaigns/${campaign}/test`)).status).toBe(202);
});

it("refuses wrong, replaced, used and other people's codes", async () => {
  const ann = await newUser();
  const bob = await newUser("bob@example.com");
  const old = await codes.issue(ann.id);
  const code = await codes.issue(ann.id);
  for (const response of [await ann.confirm(old), await bob.confirm(code)]) {
    expect([response.status, response.body.error.code]).toEqual([400, "INVALID_CODE"]);
  }
  expect((await ann.confirm("123")).body.error.code).toBe("VALIDATION_ERROR");
  const results = await Promise.all([ann.confirm(code), ann.confirm(code)]);
  expect(results.map((result) => result.status).sort()).toEqual([200, 400]);
  expect(await verifiedAt(bob.id)).toBeNull();
});

it("stops accepting even the right code after five tries, and a new code starts again", async () => {
  const { id, confirm } = await newUser();
  const code = await codes.issue(id);
  const wrong = code === "00000000" ? "00000001" : "00000000";
  for (let i = 0; i < 5; i += 1) expect((await confirm(wrong)).status).toBe(400);
  expect((await confirm(code)).status).toBe(400);
  expect((await confirm(await codes.issue(id))).status).toBe(200);
});

it("sends at most three more codes an hour", async () => {
  const { post } = await newUser();
  const statuses = [];
  for (let i = 0; i < 4; i += 1) statuses.push((await post("/auth/verification")).status);
  expect(statuses).toEqual([202, 202, 202, 429]);
  expect(await api.queue.getWaitingCount()).toBe(4);
});

it("counts a password reset by email as proof of the address", async () => {
  const { id } = await newUser();
  const token = await createPasswordResets(api.redis).issue(id);
  await request(api.app).post("/api/auth/reset-password").send({ token, password: "a brand new password" });
  expect(await verifiedAt(id)).toBeInstanceOf(Date);
});
