import { createLogger } from "@outreachiq/shared/logger";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { type AppOptions, createApp } from "../src/app";
import { loadApiConfig } from "../src/config/env";
import { errorHandler } from "../src/middleware/errorHandler";
import { requestLogger } from "../src/middleware/requestLogger";

const origin = "http://localhost:5173";

function setup({ redisUp = true, proxyHops = 0 } = {}) {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger({ service: "api", write: (line) => lines.push(JSON.parse(line)) });
  const app = createApp({
    config: loadApiConfig({ ...process.env, CORS_ORIGINS: origin, TRUST_PROXY_HOPS: String(proxyHops) }),
    logger,
    prisma: { $queryRaw: async () => [1] } as unknown as AppOptions["prisma"],
    redis: {
      ping: () => (redisUp ? Promise.resolve("PONG") : Promise.reject(new Error("down"))),
    } as unknown as AppOptions["redis"],
    queue: {} as AppOptions["queue"],
  });
  return { app, lines, logger };
}

describe("health routes", () => {
  it("reports ready when both dependencies answer", async () => {
    const response = await request(setup().app).get("/ready");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ready", checks: { database: "ok", redis: "ok" } });
  });

  it("stays alive but not ready when Redis is down", async () => {
    const { app } = setup({ redisUp: false });
    expect((await request(app).get("/health")).status).toBe(200);
    const ready = await request(app).get("/ready");
    expect(ready.status).toBe(503);
    expect(ready.body.checks).toEqual({ database: "ok", redis: "error" });
  });
});

describe("errors", () => {
  it("returns the standard shape for an unknown route", async () => {
    const response = await request(setup().app).get("/missing");
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: { code: "NOT_FOUND", message: "Route not found" } });
  });

  it("returns 400 for malformed JSON and 413 for a large body", async () => {
    const send = (body: string) =>
      request(setup().app).post("/missing").set("Content-Type", "application/json").send(body);
    const malformed = await send("{");
    expect([malformed.status, malformed.body.error.code]).toEqual([400, "INVALID_JSON"]);
    const large = await send(JSON.stringify("x".repeat(1_100_000)));
    expect([large.status, large.body.error.code]).toEqual([413, "PAYLOAD_TOO_LARGE"]);
  });

  it("logs an unexpected error but hides it from the client", async () => {
    const { lines, logger } = setup();
    const app = express();
    app.use(requestLogger(logger));
    app.get("/fail", () => {
      throw new Error("internal detail");
    });
    app.use(errorHandler(logger));

    const response = await request(app).get("/fail");
    expect(response.status).toBe(500);
    expect(response.text).not.toContain("internal detail");
    expect(lines.find((line) => line.event === "unhandled_error")).toMatchObject({
      errorMessage: "internal detail",
      requestId: response.headers["x-request-id"],
    });
  });
});

describe("request handling", () => {
  it("logs the path without the query string", async () => {
    const { app, lines } = setup();
    await request(app).get("/health?token=private");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ event: "http_request", method: "GET", path: "/health", status: 200 });
    expect(JSON.stringify(lines)).not.toContain("private");
  });

  it("sets security headers and hides Express", async () => {
    const { headers } = await request(setup().app).get("/health");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["content-security-policy"]).toBeDefined();
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  it("gives CORS permission only to configured origins", async () => {
    const { app } = setup();
    const allowed = await request(app).get("/health").set("Origin", origin);
    expect(allowed.headers["access-control-allow-origin"]).toBe(origin);

    // Browsers send "Origin: null" for some plain forms. The request must still
    // be served; the browser just may not share the response with other sites.
    for (const other of ["https://evil.example", "null"]) {
      const response = await request(app).get("/health").set("Origin", other);
      expect(response.status).toBe(200);
      expect(response.headers["access-control-allow-origin"]).toBeUndefined();
    }
  });

  it("ignores X-Forwarded-For unless a proxy is configured", () => {
    const trusts = (proxyHops: number) =>
      (setup({ proxyHops }).app.get("trust proxy fn") as (ip: string, hop: number) => boolean)("1.2.3.4", 0);
    expect(trusts(0)).toBe(false);
    expect(trusts(1)).toBe(true);
  });
});
