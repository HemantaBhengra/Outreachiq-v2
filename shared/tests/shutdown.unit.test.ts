import { afterEach, describe, expect, it, vi } from "vitest";
import { createLogger } from "../src/logger";
import { createShutdown } from "../src/shutdown";

const logger = createLogger({ service: "test", write: () => {} });

afterEach(() => {
  vi.useRealTimers();
});

describe("createShutdown", () => {
  it("runs the steps in order, once, even when two signals arrive", async () => {
    const calls: string[] = [];
    const exit = vi.fn();
    const step = (name: string) => ({ name, run: async () => calls.push(name) });
    const shutdown = createShutdown({ logger, exit, steps: [step("http"), step("redis")] });

    await Promise.all([shutdown("SIGINT"), shutdown("SIGTERM")]);
    expect(calls).toEqual(["http", "redis"]);
    expect(exit).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("still runs later steps when one fails, and exits with 1", async () => {
    const last = vi.fn(async () => {});
    const exit = vi.fn();
    const failing = { name: "http", run: () => Promise.reject(new Error("boom")) };
    await createShutdown({ logger, exit, steps: [failing, { name: "database", run: last }] })("SIGTERM");
    expect(last).toHaveBeenCalledOnce();
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("forces an exit when a step hangs", async () => {
    vi.useFakeTimers();
    const exit = vi.fn();
    const hanging = { name: "http", run: () => new Promise(() => {}) };
    void createShutdown({ logger, exit, steps: [hanging], timeoutMs: 1_000 })("SIGTERM");
    await vi.advanceTimersByTimeAsync(1_000);
    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });
});
