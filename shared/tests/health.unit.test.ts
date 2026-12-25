import { describe, expect, it } from "vitest";
import { checkHealth } from "../src/health";
import { createLogger } from "../src/logger";

const logger = createLogger({ service: "test", write: () => {} });

describe("checkHealth", () => {
  it("treats a dependency that never answers as failed", async () => {
    const report = await checkHealth(
      { prisma: { $queryRaw: () => new Promise(() => {}) }, redis: { ping: async () => "PONG" } },
      logger,
      20
    );
    expect(report).toEqual({ ready: false, checks: { database: "error", redis: "ok" } });
  });
});
