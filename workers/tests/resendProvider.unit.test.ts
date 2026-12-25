import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { startFakeResend } from "../../tests/fakeResend";
import { EmailRejectedError } from "../src/providers/emailProvider";
import { createResendProvider } from "../src/providers/resendProvider";

// The real Resend SDK, talking to a local server.
let fake: Awaited<ReturnType<typeof startFakeResend>>;
beforeAll(async () => {
  fake = await startFakeResend();
  vi.stubEnv("RESEND_BASE_URL", fake.url);
});
beforeEach(() => void (fake.requests.length = 0));
afterAll(() => fake.close());

const send = (signal = new AbortController().signal) =>
  createResendProvider({ apiKey: "test", from: "Ann <ann@example.com>" }).send({
    to: "bo@example.com", replyTo: "me@example.com", subject: "Hi", text: "Text", headers: { "List-Unsubscribe": "<u>" },
    tags: { delivery_id: "d1", user_id: "u1" }, idempotencyKey: "d1", signal,
  });

it("sends the email with its key, headers and tags", async () => {
  expect(await send()).toEqual({ messageId: "email-1" });
  expect(fake.requests).toEqual([{
    key: "d1",
    body: {
      from: "Ann <ann@example.com>", to: "bo@example.com", reply_to: "me@example.com", subject: "Hi", text: "Text",
      headers: { "List-Unsubscribe": "<u>" },
      tags: [{ name: "delivery_id", value: "d1" }, { name: "user_id", value: "u1" }],
    },
  }]);
});

it.each([
  [422, "validation_error", true],
  [400, "validation_error", true],
  [409, "invalid_idempotent_request", true],
  [409, "concurrent_idempotent_requests", false],
  [429, "rate_limit_exceeded", false],
  [401, "invalid_api_key", false],
  [500, "internal_server_error", false],
])("treats %s %s as permanent: %s", async (status, name, permanent) => {
  fake.failNext(status, name);
  const error = await send().catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(Error);
  expect(error instanceof EmailRejectedError).toBe(permanent);
});

it("keeps addresses out of the error, which is logged", async () => {
  fake.failNext(422, "validation_error", "Cannot send to bo@example.com now");
  await expect(send()).rejects.toThrow("Resend: validation_error (422): Cannot send to [address] now");
});

it("treats no answer as temporary", async () => {
  const error = await send(AbortSignal.abort()).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(Error);
  expect(error).not.toBeInstanceOf(EmailRejectedError);
});
