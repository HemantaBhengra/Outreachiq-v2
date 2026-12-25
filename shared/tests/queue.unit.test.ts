import { expect, it } from "vitest";
import { retryDelay } from "../src/queue";

it("doubles the retry delay up to fifteen minutes", () => {
  expect([1, 2, 3, 20].map((attempt) => retryDelay(attempt, 30_000))).toEqual([30_000, 60_000, 120_000, 900_000]);
});
