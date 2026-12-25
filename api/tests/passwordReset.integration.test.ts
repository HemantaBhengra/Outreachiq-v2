import { createPasswordResets } from "@outreachiq/shared/passwordReset";
import request from "supertest";
import { expect, it } from "vitest";
import { password, useTestApi } from "./testApi";

const api = useTestApi();
const post = (path: string, body: object) => request(api.app).post(`/api/auth/${path}`).send(body);
const forgot = (email: string) => post("forgot-password", { email });
/** Registration queues a confirmation code too, which is not counted here. */
const resetJobs = async () =>
  (await api.queue.getWaiting()).map((job) => job.data).filter((data) => "passwordResetUserId" in data);
const resets = createPasswordResets(api.redis);
const me = (token: string) => request(api.app).get("/api/auth/me").set("Authorization", `Bearer ${token}`);

it("answers the same for known and unknown emails, and queues only the user ID", async () => {
  const { id } = await api.register();
  const [known, unknown] = [await forgot("ANN@example.com"), await forgot("bob@example.com")];
  expect([known.status, known.text]).toEqual([202, unknown.text]);
  expect(unknown.status).toBe(202);
  await expect.poll(resetJobs).toEqual([{ passwordResetUserId: id }]);
});

it("sends at most three links an hour to one account", async () => {
  await api.register();
  for (let i = 0; i < 5; i += 1) expect((await forgot("ann@example.com")).status).toBe(202);
  await expect.poll(() => api.lines.filter((line) => line.includes("password_reset_limited")).length).toBe(2);
  expect(await resetJobs()).toHaveLength(3);
});

it("changes the password once and signs out every device", async () => {
  const ann = await api.register();
  const bob = await api.register("bob@example.com");
  const token = await resets.issue(ann.id);
  const changed = { token, password: "a brand new password" };
  const results = await Promise.all([post("reset-password", changed), post("reset-password", changed)]);
  expect(results.map((result) => result.status).sort()).toEqual([204, 400]);

  expect((await me(ann.token)).status).toBe(401);
  expect((await me(bob.token)).status).toBe(200);
  expect((await post("login", { email: "ann@example.com", password })).status).toBe(401);
  const login = await post("login", { email: "ann@example.com", password: changed.password });
  expect((await me(login.body.token)).status).toBe(200);
});

it("refuses a wrong, replaced or expired link and a weak password, which does not use up the link", async () => {
  const { id } = await api.register();
  const old = await resets.issue(id);
  const token = await resets.issue(id);
  for (const bad of [old, `${id}.wrong`, id, "x", "gone.abc"]) {
    const response = await post("reset-password", { token: bad, password: "a brand new password" });
    expect([response.status, response.body.error.code]).toEqual([400, "INVALID_RESET_LINK"]);
  }
  expect((await post("reset-password", { token, password: "short" })).body.error.code).toBe("VALIDATION_ERROR");
  const ttl = await api.redis.ttl(`auth:reset:${id}`);
  expect(ttl).toBeGreaterThan(3_500);
  expect(ttl).toBeLessThanOrEqual(3_600);
  expect((await post("reset-password", { token, password: "a brand new password" })).status).toBe(204);
});
