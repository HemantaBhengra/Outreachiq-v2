import { AxiosError, type AxiosResponse } from "axios";
import { describe, expect, it } from "vitest";
import { errorMessage, fieldErrors } from "../src/lib/errors";
import { campaignSchema, registerSchema } from "../src/lib/validation";
import type { DeliveryStats } from "../src/types/api";
import { decodeText, parseCsv, readRecipients } from "../src/utils/csv";
import { formatPercent, toLocalInput } from "../src/utils/format";
import { rates, sentCount, waitingCount } from "../src/utils/stats";

const none: DeliveryStats = {
  total: 0, pending: 0, queued: 0, processing: 0, accepted: 0, delivered: 0, bounced: 0, failed: 0, suppressed: 0, unknown: 0, cancelled: 0,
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

describe("CSV files", () => {
  it("reads quotes, line breaks in quotes, Windows line ends and other separators", () => {
    expect(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n')).toEqual([["a", "b"], ['x, "y"', "1\n2"]]);
    expect(parseCsv("a;b\n1;2")).toEqual([["a", "b"], ["1", "2"]]);
    expect(parseCsv("a\tb\n\t2")).toEqual([["a", "b"], ["", "2"]]);
  });

  it("finds the columns, joins first and last names, and reports bad rows by their number", () => {
    const text = "Company,First_Name,Last Name,E-mail\nX,Bo,Lee,bo@example.com\n\nX,Cy,,nope\nX,,,di@example.com\nX,Bo,Again,BO@example.com";
    expect(readRecipients(text)).toEqual({
      recipients: [{ name: "Bo Lee", email: "bo@example.com" }],
      problems: [
        { row: 4, message: expect.stringContaining("email") },
        { row: 5, message: expect.stringContaining("name") },
      ],
      repeated: 1,
    });
    expect(readRecipients("a,b\n1,2")).toBeNull();
    expect(readRecipients("")).toBeNull();
  });

  it("reads files that Excel saved in the Windows encoding", () => {
    expect(decodeText(new Uint8Array([0x5a, 0x6f, 0xeb]).buffer)).toBe("Zoë");
    expect(decodeText(new TextEncoder().encode("Zoë").buffer as ArrayBuffer)).toBe("Zoë");
  });
});

it("refuses a mistyped placeholder before the form is sent", () => {
  const campaign = { name: "a", subject: "Hi {{first_name}}", body: "b" };
  expect(campaignSchema.safeParse(campaign).success).toBe(true);
  expect(campaignSchema.safeParse({ ...campaign, body: "{{frist_name}}" }).success).toBe(false);
});

it("fills a date field with local time", () => {
  expect(toLocalInput(new Date(2026, 11, 28, 9, 5))).toBe("2026-12-28T09:05");
});

it("checks forms with the API's limits", () => {
  const user = { name: "Ann", email: "ann@example.com" };
  expect(registerSchema.safeParse({ ...user, password: "é".repeat(36) }).success).toBe(true);
  expect(registerSchema.safeParse({ ...user, password: "é".repeat(37) }).success).toBe(false);
  expect(campaignSchema.safeParse({ name: "a", subject: "b", body: " \n" }).success).toBe(false);
});
