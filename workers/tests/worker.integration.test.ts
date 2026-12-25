import { describe, expect, it } from "vitest";
import { startProcess } from "../../tests/processes";

describe("worker process", () => {
  it("starts without the API and connects to PostgreSQL and Redis", async () => {
    const worker = startProcess("workers/src/index.ts");
    try {
      await worker.waitFor("worker_started");
    } finally {
      await worker.kill();
    }
  });

  it("exits with an error, without printing credentials, when PostgreSQL is unreachable", async () => {
    const worker = startProcess("workers/src/index.ts", {
      DATABASE_URL: "postgresql://user:hidden-pass@127.0.0.1:1/app",
    });
    expect(await worker.closed).toBe(1);
    expect(worker.output()).toContain('"event":"worker_start_failed"');
    expect(worker.output()).not.toContain("hidden-pass");
  });
});
