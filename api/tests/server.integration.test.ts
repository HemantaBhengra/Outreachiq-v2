import { describe, expect, it } from "vitest";
import { startProcess } from "../../tests/processes";

const API_PORT = "3911";

describe("API process", () => {
  it("connects to PostgreSQL and Redis and serves requests", async () => {
    const api = startProcess("api/src/server.ts", { API_PORT });
    try {
      await api.waitFor("api_started");
      const response = await fetch(`http://127.0.0.1:${API_PORT}/ready`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ status: "ready", checks: { database: "ok", redis: "ok" } });
    } finally {
      await api.kill();
    }
  });

  it("exits with an error, without printing credentials, when Redis is unreachable", async () => {
    const api = startProcess("api/src/server.ts", { API_PORT, REDIS_URL: "redis://:hidden-pass@127.0.0.1:1" });
    expect(await api.closed).toBe(1);
    expect(api.output()).toContain('"event":"api_start_failed"');
    expect(api.output()).not.toContain("hidden-pass");
  });
});
