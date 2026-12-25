import { describe, expect, it } from "vitest";
import { loadApiConfig } from "../src/config/env";

const valid = {
  DATABASE_URL: "postgresql://localhost/app",
  REDIS_URL: "redis://localhost",
  JWT_SECRET: "s".repeat(32),
  UNSUBSCRIBE_SECRET: "u".repeat(32),
};

describe("loadApiConfig", () => {
  it("uses safe defaults", () => {
    expect(loadApiConfig(valid)).toMatchObject({ API_PORT: 3000, CORS_ORIGINS: [], TRUST_PROXY_HOPS: 0 });
  });

  it("requires a long JWT secret, so the .env.example placeholder is refused", () => {
    expect(() => loadApiConfig({ ...valid, JWT_SECRET: "change-me" })).toThrow("JWT_SECRET");
  });

  it("splits the list of CORS origins", () => {
    const config = loadApiConfig({ ...valid, CORS_ORIGINS: "http://localhost:5173, https://app.example.com" });
    expect(config.CORS_ORIGINS).toEqual(["http://localhost:5173", "https://app.example.com"]);
  });

  it.each(["*", "localhost:5173", "http://localhost:5173/"])("rejects the CORS origin %s", (origin) => {
    expect(() => loadApiConfig({ ...valid, CORS_ORIGINS: origin })).toThrow("CORS_ORIGINS");
  });
});
