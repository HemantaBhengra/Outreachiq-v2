import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";
import { errorMessage, fieldErrors } from "../src/lib/errors";
import { campaignSchema, registerSchema } from "../src/lib/validation";
import type { DeliveryStats } from "../src/types/api";
import { formatPercent } from "../src/utils/format";
import { rates, sentCount, waitingCount } from "../src/utils/stats";

const none: DeliveryStats = {
  total: 0, pending: 0, queued: 0, processing: 0, accepted: 0, delivered: 0, bounced: 0, failed: 0, suppressed: 0, unknown: 0,
};

describe("statistics", () => {
  const stats = { ...none, pending: 1, queued: 2, processing: 3, accepted: 4, delivered: 5, bounced: 1, failed: 10 };

  it("counts sent and waiting emails", () => {
    expect([sentCount(stats), waitingCount(stats)]).toEqual([10, 6]);
  });

  it("does not count accepted emails as delivered", () => {
    expect(rates(stats)).toEqual({ delivered: 0.5, bounced: 0.1, failed: 0.5 });
  });

  it("has no rate when nothing was sent, which is not 0%", () => {
    expect(rates(none)).toEqual({ delivered: null, bounced: null, failed: null });
    expect([formatPercent(null), formatPercent(0), formatPercent(0.125)]).toEqual(["–", "0%", "12.5%"]);
  });
});

describe("errors", () => {
  const response = (error: object) =>
    new AxiosError("x", undefined, undefined, undefined, { data: { error } } as AxiosResponse);

  it("shows the API's message, and a clear one when there is no answer", () => {
    expect(errorMessage(response({ code: "X", message: "Already used" }))).toBe("Already used");
    expect(errorMessage(new AxiosError("Network Error"))).toContain("cannot be reached");
    expect(errorMessage(new Error("internal detail"))).not.toContain("internal detail");
  });

  it("reads field errors only from a validation error", () => {
    const details = [{ field: "email", message: "Invalid" }];
    expect(fieldErrors(response({ code: "VALIDATION_ERROR", message: "", details }))).toEqual(details);
    expect(fieldErrors(response({ code: "RECIPIENT_SUPPRESSED", message: "", details: { recipientIds: [] } }))).toEqual([]);
  });
});

it("checks forms with the API's limits", () => {
  const user = { name: "Ann", email: "ann@example.com" };
  expect(registerSchema.safeParse({ ...user, password: "é".repeat(36) }).success).toBe(true);
  expect(registerSchema.safeParse({ ...user, password: "é".repeat(37) }).success).toBe(false);
  expect(campaignSchema.safeParse({ name: "a", subject: "b", body: " \n" }).success).toBe(false);
});
