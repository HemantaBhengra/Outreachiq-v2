import { expect, it } from "vitest";
import { loadWorkerConfig } from "../src/config/env";

const valid = {
  DATABASE_URL: "postgresql://localhost/app", REDIS_URL: "redis://localhost", UNSUBSCRIBE_SECRET: "u".repeat(32),
};
const resend = { ...valid, EMAIL_PROVIDER: "resend", RESEND_API_KEY: "key", EMAIL_FROM: "Ann <ann@example.com>" };

it("never sends real email unless told to", () => {
  expect(loadWorkerConfig(valid).EMAIL_PROVIDER).toBe("simulated");
  expect(loadWorkerConfig({ ...valid, RESEND_API_KEY: "key" }).EMAIL_PROVIDER).toBe("simulated");
  expect(loadWorkerConfig(resend).EMAIL_PROVIDER).toBe("resend");
});

it.each([
  ["RESEND_API_KEY", { RESEND_API_KEY: "" }],
  ["EMAIL_FROM", { EMAIL_FROM: "" }],
  ["EMAIL_FROM", { EMAIL_FROM: "Ann" }],
  ["PUBLIC_API_URL", { NODE_ENV: "production", PUBLIC_API_URL: "http://api.example.com" }],
  ["PUBLIC_WEB_URL", { NODE_ENV: "production", PUBLIC_API_URL: "https://api.example.com" }],
])("reports a wrong %s", (name, change) => {
  expect(() => loadWorkerConfig({ ...resend, ...change })).toThrow(name);
});
