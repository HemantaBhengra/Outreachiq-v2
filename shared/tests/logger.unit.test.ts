import { describe, expect, it } from "vitest";
import { createLogger, errorFields } from "../src/logger";

function setup(level?: "debug" | "warn") {
  const lines: Record<string, unknown>[] = [];
  const logger = createLogger({ service: "test", level, write: (line) => lines.push(JSON.parse(line)) });
  return { lines, logger };
}

describe("createLogger", () => {
  it("writes one JSON object with the service, level, event and fields", () => {
    const { lines, logger } = setup();
    logger.info("job_done", { jobId: "1" });
    expect(lines).toEqual([
      { time: expect.any(String), level: "info", service: "test", event: "job_done", jobId: "1" },
    ]);
  });

  it("skips lines below the configured level", () => {
    const { lines, logger } = setup("warn");
    logger.info("hidden");
    logger.error("shown");
    expect(lines.map((line) => line.event)).toEqual(["shown"]);
  });

  it("adds child fields to every line", () => {
    const { lines, logger } = setup();
    logger.child({ jobId: "1" }).child({ attempt: 2 }).warn("retry");
    expect(lines[0]).toMatchObject({ jobId: "1", attempt: 2, event: "retry" });
  });
});

describe("errorFields", () => {
  it("keeps the name, message and code", () => {
    const error = Object.assign(new TypeError("bad"), { code: "E_BAD" });
    expect(errorFields(error)).toEqual({ errorName: "TypeError", errorMessage: "bad", errorCode: "E_BAD" });
    expect(errorFields("text")).toEqual({ errorName: "NonError" });
  });
});
