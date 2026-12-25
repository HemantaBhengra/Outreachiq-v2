import { describe, expect, it } from "vitest";
import { commonEnvSchema, parseEnv } from "../src/env";

const valid = {
  DATABASE_URL: "postgresql://user:db-secret@localhost:5432/app",
  REDIS_URL: "redis://:redis-secret@localhost:6379",
};

describe("parseEnv", () => {
  it("applies defaults, also for empty values", () => {
    expect(parseEnv(commonEnvSchema, { ...valid, LOG_LEVEL: "" })).toEqual({
      ...valid,
      NODE_ENV: "development",
      DAILY_EMAIL_LIMIT: 100,
      LOG_LEVEL: "info",
    });
  });

  it("reports every invalid variable by name", () => {
    expect(() => parseEnv(commonEnvSchema, { LOG_LEVEL: "loud" })).toThrow(
      /LOG_LEVEL[\s\S]*DATABASE_URL[\s\S]*REDIS_URL/
    );
  });

  it("never includes a value in the error", () => {
    const parse = () =>
      parseEnv(commonEnvSchema, { DATABASE_URL: "mysql://root:db-secret@host/app", REDIS_URL: "redis-secret" });
    expect(parse).toThrow("DATABASE_URL");
    expect(parse).not.toThrow(/secret/);
  });
});
