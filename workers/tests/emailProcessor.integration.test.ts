import { describe, expect, it, vi } from "vitest";
import { useTestServices } from "../../tests/testDatabase";
import { createEmailCodes } from "@outreachiq/shared/emailVerification";
import { createPasswordResets } from "@outreachiq/shared/passwordReset";
import { createEmailProcessor, RetryLaterError } from "../src/processors/emailProcessor";
import { type EmailMessage, EmailRejectedError } from "../src/providers/emailProvider";
import { startSweeper } from "../src/services/sweeper";

const { lines, logger, prisma, queue, redis } = useTestServices();

const unsubscribeSecret = process.env.UNSUBSCRIBE_SECRET!;
const DAY = 24 * 60 * 60 * 1_000;
const ago = (ms: number) => new Date(Date.now() - ms);

/** A launched campaign with one queued delivery per recipient. */
async function launched(count: number) {
  const user = await prisma.user.create({ data: { name: "Ann", email: "ann@example.com", passwordHash: "x" } });
  const campaign = await prisma.campaign.create({
    data: { userId: user.id, name: "n", subject: "Hello", body: "Hi there", status: "QUEUED" },
  });
  const jobs: {
    id: string;
    email: string;
    recipientId: string;
    data: { deliveryId: string; campaignId: string };
  }[] = [];
  for (let i = 0; i < count; i += 1) {
    const email = `r${i}@example.com`;
    const recipient = await prisma.recipient.create({ data: { userId: user.id, name: "R", email } });
    const { id } = await prisma.emailDelivery.create({
      data: { campaignId: campaign.id, recipientId: recipient.id, email, status: "QUEUED" },
    });
    jobs.push({ id, email, recipientId: recipient.id, data: { deliveryId: id, campaignId: campaign.id } });
  }
  return {
    user,
    jobs,
    delivery: (index = 0) => prisma.emailDelivery.findUniqueOrThrow({ where: { id: jobs[index]!.id } }),
    campaign: () => prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } }),
  };
}

function setup() {
  const send = vi.fn(async ({ idempotencyKey }: EmailMessage) => ({ messageId: `m-${idempotencyKey}` }));
  return { send, process: createEmailProcessor({ prisma, redis, logger, provider: { name: "fake", idempotencyWindowMs: DAY, send }, sendTimeoutMs: 100, unsubscribeSecret, publicApiUrl: "https://api.example.com", publicWebUrl: "https://app.example.com" }) };
}

describe("processing a job", () => {
  it("sends the email, records it, and completes the campaign only after the last one", async () => {
    const { send, process } = setup();
    const { user, jobs, delivery, campaign } = await launched(2);
    expect(await process(jobs[0]!)).toEqual({ outcome: "accepted", messageId: `m-${jobs[0]!.id}` });
    expect(send).toHaveBeenCalledExactlyOnceWith({
      to: "r0@example.com",
      subject: "Hello",
      text: expect.stringMatching(/^Hi there\n\n--\nUnsubscribe: https:\/\/api\.example\.com\/api\/unsubscribe\?token=/),
      headers: expect.objectContaining({ "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }),
      tags: { delivery_id: jobs[0]!.id, user_id: user.id },
      idempotencyKey: jobs[0]!.id,
      signal: expect.any(AbortSignal),
    });
    expect(await delivery()).toMatchObject({
      status: "ACCEPTED", attemptCount: 1, providerMessageId: `m-${jobs[0]!.id}`, sentAt: expect.any(Date),
    });
    expect(await campaign()).toMatchObject({ status: "PROCESSING", completedAt: null });

    await process(jobs[1]!);
    expect(await campaign()).toMatchObject({ status: "COMPLETED", completedAt: expect.any(Date) });
  });

  it("sends once when the same job runs five times at the same moment", async () => {
    const { send, process } = setup();
    const { jobs, delivery } = await launched(1);
    const results = await Promise.all(Array.from({ length: 5 }, () => process(jobs[0]!)));
    expect(send).toHaveBeenCalledOnce();
    expect(results.filter((result) => result.outcome === "skipped")).toHaveLength(4);
    expect((await delivery()).attemptCount).toBe(1);
  });

  it("completes the campaign when its last deliveries finish at the same time", async () => {
    const { process } = setup();
    const { jobs, campaign } = await launched(20);
    await Promise.all(jobs.map(process));
    expect((await campaign()).status).toBe("COMPLETED");
  });

  it("does not send to someone who opted out or was removed after the launch", async () => {
    const { send, process } = setup();
    const { user, jobs, delivery, campaign } = await launched(2);
    await prisma.suppression.create({ data: { userId: user.id, email: jobs[0]!.email, reason: "UNSUBSCRIBED" } });
    await prisma.recipient.delete({ where: { id: jobs[1]!.recipientId } });
    for (const [index, job] of jobs.entries()) {
      expect(await process(job)).toEqual({ outcome: "suppressed" });
      expect(await delivery(index)).toMatchObject({ status: "SUPPRESSED", sentAt: null });
    }
    expect(send).not.toHaveBeenCalled();
    expect((await campaign()).status).toBe("COMPLETED");
  });

  it("ignores another user's suppression of the same address", async () => {
    const { process } = setup();
    const { jobs } = await launched(1);
    const bob = await prisma.user.create({ data: { name: "Bob", email: "bob@example.com", passwordHash: "x" } });
    await prisma.suppression.create({ data: { userId: bob.id, email: jobs[0]!.email, reason: "UNSUBSCRIBED" } });
    expect((await process(jobs[0]!)).outcome).toBe("accepted");
  });

  it("records a rejection without retrying, and fails the campaign only if every delivery failed", async () => {
    const { send, process } = setup();
    send.mockRejectedValueOnce(new EmailRejectedError("rejected"));
    const mixed = await launched(2);
    for (const job of mixed.jobs) await process(job);
    expect(await mixed.delivery(0)).toMatchObject({
      status: "FAILED", lastError: "rejected", failedAt: expect.any(Date), sentAt: null,
    });
    expect((await mixed.campaign()).status).toBe("COMPLETED");

    await prisma.user.deleteMany();
    send.mockRejectedValue(new EmailRejectedError("rejected"));
    const allFailed = await launched(2);
    for (const job of allFailed.jobs) await process(job);
    expect((await allFailed.campaign()).status).toBe("FAILED");
  });

  it("never records FAILED when the email was accepted but saving that failed", async () => {
    const { send, process } = setup();
    send.mockResolvedValue({ messageId: "same" }); // The second save breaks a unique index.
    const { jobs, delivery, campaign } = await launched(2);
    await process(jobs[0]!);
    await expect(process(jobs[1]!)).rejects.toMatchObject({ code: "P2002" });
    expect((await delivery(1)).status).toBe("PROCESSING");
    expect((await campaign()).status).toBe("PROCESSING");
  });

  it("skips a job whose delivery is gone and rejects a malformed one", async () => {
    const { send, process } = setup();
    expect(await process({ id: 1, data: { deliveryId: "gone", campaignId: "gone" } })).toEqual({
      outcome: "skipped", reason: "not_found",
    });
    await expect(process({ id: 1, data: { deliveryId: 5 } })).rejects.toThrow();
    expect(send).not.toHaveBeenCalled();
  });

  it("does not log addresses or email content", async () => {
    const { process } = setup();
    const { jobs } = await launched(1);
    await process(jobs[0]!);
    const logs = lines.join("\n");
    expect(logs).toContain(jobs[0]!.id);
    for (const text of ["r0@example.com", "Hi there"]) expect(logs).not.toContain(text);
  });
});

describe("personal emails", () => {
  it("sends the same text on every attempt, even if the recipient is renamed in between", async () => {
    const { send, process } = setup();
    send.mockRejectedValueOnce(new Error("busy"));
    const { jobs } = await launched(1);
    await prisma.campaign.updateMany({ data: { subject: "For {{first_name}}", body: "Dear {{name}} ({{email}})" } });
    await prisma.emailDelivery.updateMany({ data: { name: "Bo Lee" } });
    await prisma.recipient.updateMany({ data: { name: "Renamed" } });
    await expect(process(jobs[0]!)).rejects.toThrow(RetryLaterError);
    await process(jobs[0]!);
    const [first, second] = send.mock.calls.map(([message]) => message);
    expect(first).toMatchObject({ subject: "For Bo", text: expect.stringMatching(/^Dear Bo Lee \(r0@example\.com\)\n/) });
    expect([second!.subject, second!.text]).toEqual([first!.subject, first!.text]);
  });

  it("uses the recipient's current name for emails launched before names were saved", async () => {
    const { send, process } = setup();
    const { jobs } = await launched(1);
    await prisma.campaign.updateMany({ data: { body: "Dear {{name}}" } });
    await process(jobs[0]!);
    expect(send.mock.calls[0]![0].text).toMatch(/^Dear R\n/);
  });
});

describe("test emails", () => {
  const draft = async () => {
    const user = await prisma.user.create({ data: { name: "Ann Lee", email: "ann@example.com", passwordHash: "x" } });
    const { id } = await prisma.campaign.create({ data: { userId: user.id, name: "n", subject: "Hi {{first_name}}", body: "Text" } });
    return { user, id, job: { id: "job-1", data: { testCampaignId: id, userId: user.id } } };
  };

  it("sends the campaign to its author and changes nothing else", async () => {
    const { send, process } = setup();
    const { id, user, job } = await draft();
    expect(await process(job)).toEqual({ outcome: "accepted" });
    expect(send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ to: "ann@example.com", subject: "[Test] Hi Ann", headers: {}, idempotencyKey: "test-job-1" })
    );
    expect(send.mock.calls[0]![0].text).not.toContain("/api/unsubscribe");
    expect(await prisma.emailDelivery.count()).toBe(0);
    expect((await prisma.campaign.findUniqueOrThrow({ where: { id } })).status).toBe("DRAFT");
    expect(lines.join("\n")).not.toContain(user.email);
  });

  it("retries a temporary error, but not a rejection or a deleted campaign", async () => {
    const { send, process } = setup();
    const { id, job } = await draft();
    send.mockRejectedValueOnce(new Error("busy"));
    await expect(process(job)).rejects.toThrow("busy");
    send.mockRejectedValueOnce(new EmailRejectedError("rejected"));
    expect(await process(job)).toEqual({ outcome: "failed" });
    await prisma.campaign.delete({ where: { id } });
    expect(await process(job)).toEqual({ outcome: "skipped" });
  });
});

describe("stopping and replies", () => {
  it("sends nothing more for a stopped campaign, also when a retry was waiting", async () => {
    const { send, process } = setup();
    const { jobs, delivery, campaign } = await launched(1);
    send.mockImplementationOnce(async () => {
      await prisma.campaign.updateMany({ data: { status: "STOPPED" } });
      throw new Error("busy");
    });
    await expect(process(jobs[0]!)).rejects.toThrow(RetryLaterError);
    expect(await process(jobs[0]!)).toEqual({ outcome: "cancelled" });
    expect(send).toHaveBeenCalledOnce();
    expect((await delivery()).status).toBe("CANCELLED");
    expect((await campaign()).status).toBe("STOPPED");
  });

  it("sends answers to the author only if that address was confirmed", async () => {
    const { send, process } = setup();
    const { jobs } = await launched(2);
    await process(jobs[0]!);
    await prisma.user.updateMany({ data: { emailVerifiedAt: new Date() } });
    await process(jobs[1]!);
    expect(send.mock.calls.map(([message]) => message.replyTo)).toEqual([undefined, "ann@example.com"]);
  });
});

describe("confirmation emails", () => {
  it("sends a code that works, without logging it", async () => {
    const { send, process } = setup();
    const { id } = await prisma.user.create({ data: { name: "http://evil.example", email: "ann@example.com", passwordHash: "x" } });
    expect(await process({ id: "1", data: { verifyEmailUserId: id } })).toEqual({ outcome: "accepted" });
    const { to, text } = send.mock.calls[0]![0];
    expect(to).toBe("ann@example.com");
    expect(text).not.toContain("evil");
    const code = /^\d{8}$/m.exec(text)![0];
    expect(lines.join("\n")).not.toContain(code);
    expect(await createEmailCodes(redis).redeem(id, code)).toBe(true);
  });
});

describe("password reset emails", () => {
  it("sends a link that works, without logging or queueing its secret", async () => {
    const { send, process } = setup();
    const { id } = await prisma.user.create({ data: { name: "http://evil.example", email: "ann@example.com", passwordHash: "x" } });
    const job = { id: "1", data: { passwordResetUserId: id } };
    send.mockRejectedValueOnce(new Error("busy"));
    await expect(process(job)).rejects.toThrow("busy");
    expect(await process(job)).toEqual({ outcome: "accepted" });
    const { to, text } = send.mock.calls[1]![0];
    expect(to).toBe("ann@example.com");
    expect(text).not.toContain("evil");
    const token = /https:\/\/app\.example\.com\/reset-password#token=(\S+)/.exec(text)![1]!;
    expect(lines.join("\n")).not.toContain(token);
    expect(await redis.get(`auth:reset:${id}`)).not.toContain(token.split(".")[1]);
    expect(await createPasswordResets(redis).redeem(token)).toBe(id);
    expect(await process({ id: "2", data: { passwordResetUserId: "gone" } })).toEqual({ outcome: "skipped" });
  });
});

describe("retries", () => {
  it("retries a temporary error with the same key, and gives up after three attempts", async () => {
    const { send, process } = setup();
    send.mockRejectedValue(new Error("busy"));
    const { jobs, delivery, campaign } = await launched(1);
    for (const attemptCount of [1, 2]) {
      await expect(process(jobs[0]!)).rejects.toThrow(RetryLaterError);
      expect(await delivery()).toMatchObject({ status: "QUEUED", attemptCount, lastError: "busy", failedAt: null });
      expect((await campaign()).status).toBe("PROCESSING");
    }
    expect(await process(jobs[0]!)).toEqual({ outcome: "failed" });
    expect(await delivery()).toMatchObject({ status: "FAILED", attemptCount: 3 });
    expect((await campaign()).status).toBe("FAILED");
    expect(new Set(send.mock.calls.map(([message]) => message.idempotencyKey)).size).toBe(1);
  });

  it("clears the error when a later attempt works", async () => {
    const { send, process } = setup();
    send.mockRejectedValueOnce(new Error("busy"));
    const { jobs, delivery } = await launched(1);
    await expect(process(jobs[0]!)).rejects.toThrow();
    await process(jobs[0]!);
    expect(await delivery()).toMatchObject({ status: "ACCEPTED", attemptCount: 2, lastError: null });
  });

  it("stops a send that takes too long and retries it", async () => {
    const { send, process } = setup();
    send.mockImplementationOnce(
      ({ signal }) =>
        new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)))
    );
    const { jobs, delivery } = await launched(1);
    await expect(process(jobs[0]!)).rejects.toThrow(RetryLaterError);
    expect((await delivery()).status).toBe("QUEUED");
  });

  it("does not let a slow worker overwrite a newer attempt", async () => {
    const { send, process } = setup();
    const { jobs, delivery } = await launched(1);
    send.mockImplementationOnce(async () => {
      // Meanwhile the sweep decided this worker was dead, and another one took over.
      await prisma.emailDelivery.update({ where: { id: jobs[0]!.id }, data: { attemptCount: 2 } });
      throw new EmailRejectedError("too late");
    });
    expect((await process(jobs[0]!)).outcome).toBe("skipped");
    expect(await delivery()).toMatchObject({ status: "PROCESSING", lastError: null });
  });
});

describe("with webhooks", () => {
  it("does not undo a delivery event that arrived before the worker saved its result", async () => {
    const { send, process } = setup();
    const { jobs, delivery } = await launched(1);
    send.mockImplementationOnce(async () => {
      await prisma.emailDelivery.update({ where: { id: jobs[0]!.id }, data: { status: "DELIVERED" } });
      return { messageId: "m1" };
    });
    await process(jobs[0]!);
    expect((await delivery()).status).toBe("DELIVERED");
  });

  it("uses a new key after the provider accepted an email and then failed to deliver it", async () => {
    const { send, process } = setup();
    const { jobs } = await launched(1);
    const { id } = jobs[0]!;
    await prisma.emailDelivery.update({ where: { id }, data: { status: "PENDING", providerMessageId: "old" } });
    await process(jobs[0]!);
    expect(send.mock.calls[0]![0].idempotencyKey).toBe(`${id}-old`);
  });
});

describe("the sweep", () => {
  const sweepOnce = async (intervalMs: number) => {
    const sweeper = startSweeper({
      prisma, queue, logger, intervalMs, stuckAfterMs: 60_000, idempotencyWindowMs: DAY, dailyLimit: 2,
    });
    await sweeper.stop();
  };

  const scheduled = async (scheduledAt: Date, emails: string[]) => {
    const user = await prisma.user.upsert({
      where: { email: "ann@example.com" }, update: {}, create: { name: "Ann", email: "ann@example.com", passwordHash: "x" },
    });
    const { id } = await prisma.campaign.create({
      data: {
        userId: user.id, name: "n", subject: "s", body: "b", status: "SCHEDULED", scheduledAt,
        recipients: { create: emails.map((email) => ({ recipient: { create: { userId: user.id, name: "R", email } } })) },
      },
    });
    return () => prisma.campaign.findUniqueOrThrow({ where: { id }, include: { deliveries: true } });
  };

  it("starts a scheduled campaign when it is due, once, even with two workers", async () => {
    const due = await scheduled(ago(1_000), ["a@example.com", "b@example.com"]);
    const later = await scheduled(new Date(Date.now() + 60_000), ["c@example.com"]);
    await Promise.all([sweepOnce(60_000), sweepOnce(60_000)]);
    expect(await due()).toMatchObject({ status: "QUEUED", launchedAt: expect.any(Date), scheduleError: null });
    expect((await due()).deliveries.map((delivery) => delivery.status)).toEqual(["QUEUED", "QUEUED"]);
    expect(await queue.getWaitingCount()).toBe(2);
    expect((await later()).status).toBe("SCHEDULED");
  });

  it("turns a scheduled campaign back into a draft, with the reason, when it cannot start", async () => {
    const tooMany = await scheduled(ago(2_000), ["a@example.com", "b@example.com", "c@example.com"]);
    const nobody = await scheduled(ago(1_000), []);
    await sweepOnce(60_000);
    expect(await tooMany()).toMatchObject({
      status: "DRAFT", scheduledAt: null, launchedAt: null, scheduleError: expect.stringContaining("2 emails a day"), deliveries: [],
    });
    expect(await nobody()).toMatchObject({ status: "DRAFT", scheduleError: "There was nobody to send to." });
  });

  it("queues deliveries that were left PENDING, but not brand-new ones", async () => {
    const { jobs, delivery } = await launched(2);
    await prisma.emailDelivery.updateMany({ data: { status: "PENDING" } });
    await prisma.emailDelivery.update({
      where: { id: jobs[0]!.id },
      data: { updatedAt: new Date(Date.now() - 120_000) },
    });
    await sweepOnce(60_000);
    expect([(await delivery(0)).status, (await delivery(1)).status]).toEqual(["QUEUED", "PENDING"]);
    expect((await queue.getWaiting()).map((job) => job.id)).toEqual([jobs[0]!.id]);
  });

  it("closes a finished campaign that a crash left open, and leaves an unfinished one", async () => {
    const { jobs, campaign } = await launched(2);
    const finish = (index: number) =>
      prisma.emailDelivery.update({ where: { id: jobs[index]!.id }, data: { status: "ACCEPTED" } });
    await finish(0);
    await sweepOnce(60_000);
    expect((await campaign()).status).toBe("QUEUED");
    await finish(1);
    await sweepOnce(60_000);
    expect((await campaign()).status).toBe("COMPLETED");
  });

  it.each([
    ["was sent recently", { attemptCount: 1 }, "PENDING"],
    ["has no attempts left", { attemptCount: 3 }, "UNKNOWN"],
    ["is older than the provider's memory", { attemptCount: 1, createdAt: ago(2 * DAY) }, "UNKNOWN"],
  ])("recovers a delivery whose worker died and that %s", async (_name, data, status) => {
    const { jobs, delivery } = await launched(2);
    const set = (index: number, updatedAt: Date) =>
      prisma.emailDelivery.update({
        where: { id: jobs[index]!.id },
        data: { ...data, status: "PROCESSING", updatedAt },
      });
    await set(0, ago(61_000));
    await set(1, ago(30_000)); // Probably still being sent.
    await sweepOnce(30_000);
    expect([(await delivery(0)).status, (await delivery(1)).status]).toEqual([status, "PROCESSING"]);
  });

  it("queues a delivery again when Redis lost its job, without duplicating one it still has", async () => {
    const { jobs, delivery } = await launched(2);
    await queue.add(jobs[1]!.data, { jobId: jobs[1]!.id });
    await prisma.emailDelivery.updateMany({ data: { updatedAt: ago(16 * 60_000) } });
    await sweepOnce(60_000); // Makes them PENDING.
    await sweepOnce(-1_000); // Queues them, as a later sweep would.
    expect([(await delivery(0)).status, (await delivery(1)).status]).toEqual(["QUEUED", "QUEUED"]);
    expect((await queue.getWaiting()).map((job) => job.id).sort()).toEqual(jobs.map((job) => job.id).sort());
  });
});
