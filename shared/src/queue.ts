import { randomUUID } from "node:crypto";
import Queue from "bull";
import { Redis } from "ioredis";
import { z } from "zod";
import { errorFields, type Logger } from "./logger";

/**
 * Jobs carry IDs only. The worker loads the current data when it sends, and no
 * addresses or email content are stored in Redis.
 */
export const emailJobSchema = z.object({
  deliveryId: z.string().min(1),
  campaignId: z.string().min(1),
});

/** A test of a campaign, sent to its author. */
export const testEmailJobSchema = z.object({
  testCampaignId: z.string().min(1),
  userId: z.string().min(1),
});

export type TestEmailJob = z.output<typeof testEmailJobSchema>;

/** The worker makes the secret link itself, so it is never stored in a job. */
export const passwordResetJobSchema = z.object({ passwordResetUserId: z.string().min(1) });

/** The same for the code that confirms an address. */
export const verifyEmailJobSchema = z.object({ verifyEmailUserId: z.string().min(1) });

export type EmailJob =
  | z.output<typeof emailJobSchema>
  | TestEmailJob
  | z.output<typeof passwordResetJobSchema>
  | z.output<typeof verifyEmailJobSchema>;
export type EmailQueue = Queue.Queue<EmailJob>;

/** After this many attempts a delivery becomes FAILED. */
export const MAX_ATTEMPTS = 3;
const MAX_RETRY_DELAY_MS = 15 * 60 * 1_000;

/** Doubles after every attempt, up to a limit: 30 s, 60 s, 120 s and so on. */
export const retryDelay = (attemptsMade: number, baseMs: number): number =>
  Math.min(baseMs * 2 ** (attemptsMade - 1), MAX_RETRY_DELAY_MS);

/** Finished jobs are removed: PostgreSQL holds the permanent record. */
export const emailJobOptions = (deliveryId: string): Queue.JobOptions => ({
  // Bull ignores a job whose ID is already in the queue.
  jobId: deliveryId,
  attempts: MAX_ATTEMPTS,
  backoff: { type: "doubling" },
  removeOnComplete: true,
  removeOnFail: true,
});

/** Someone is waiting for a test, a code or a password reset, so it goes in front of campaign emails. */
export const urgentJobOptions = (): Queue.JobOptions => ({ ...emailJobOptions(randomUUID()), lifo: true });

interface EmailQueueOptions {
  redisUrl: string;
  logger: Logger;
  /** A producer must answer quickly, so it fails when Redis is down. A consumer waits. */
  role: "producer" | "consumer";
  /** Consumer only: the wait before the second attempt. */
  retryBaseMs?: number;
  /** Consumer only. Counted in Redis, so all workers together stay below it. */
  maxPerSecond?: number;
}

export function createEmailQueue({
  redisUrl,
  logger,
  role,
  retryBaseMs = 30_000,
  maxPerSecond,
}: EmailQueueOptions) {
  const clients: Redis[] = [];
  const queue: EmailQueue = new Queue<EmailJob>("emails", {
    limiter: maxPerSecond ? { max: maxPerSecond, duration: 1_000 } : undefined,
    settings: {
      backoffStrategies: { doubling: (attemptsMade) => retryDelay(attemptsMade, retryBaseMs) },
    },
    createClient(type) {
      const client = new Redis(redisUrl, {
        connectTimeout: 5_000,
        // Bull requires both settings for its blocking and subscriber connections.
        enableReadyCheck: false,
        maxRetriesPerRequest: role === "producer" && type === "client" ? 1 : null,
      });
      clients.push(client);
      return client;
    },
  });

  let outageLogged = false;
  queue.on("error", (error) => {
    if (outageLogged) return;
    outageLogged = true;
    logger.error("queue_error", errorFields(error));
  });
  queue.client.on("ready", () => {
    outageLogged = false;
  });

  return {
    queue,
    /** Waits for jobs in progress, then closes the connections. */
    async close(): Promise<void> {
      await queue.close();
      for (const client of clients) client.disconnect();
    },
  };
}
