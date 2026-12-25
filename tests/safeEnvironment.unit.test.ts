import { describe, expect, it } from "vitest";
import { assertSafeTestEnvironment } from "./safeEnvironment";

const safe = {
  DATABASE_URL: "postgresql://u:p@localhost:5432/outreachiq_test?schema=public",
  EMAIL_PROVIDER: "simulated",
};

describe("assertSafeTestEnvironment", () => {
  it("accepts a _test database with the simulated provider", () => {
    expect(() => assertSafeTestEnvironment(safe)).not.toThrow();
  });

  it.each([
    ["a development database", { DATABASE_URL: "postgresql://u:p@localhost/outreachiq" }],
    ["a missing database URL", { DATABASE_URL: undefined }],
    ["the live email provider", { EMAIL_PROVIDER: "resend" }],
    ["a missing email provider", { EMAIL_PROVIDER: undefined }],
  ])("rejects %s", (_name, change) => {
    expect(() => assertSafeTestEnvironment({ ...safe, ...change })).toThrow("Refusing to run tests");
  });
});
