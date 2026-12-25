import { randomInt } from "node:crypto";
import type { Redis } from "./redis";

const CODE_SECONDS = 60 * 60;
const MAX_TRIES = 5;

const codeKey = (userId: string) => `auth:verify:${userId}`;
const triesKey = (userId: string) => `auth:verify-tries:${userId}`;

/**
 * Codes that prove a user can read the address they registered. A code is typed
 * in by the signed-in user. A link would be less safe: someone who received one
 * for an account they never made could confirm it with a single click.
 */
export const createEmailCodes = (redis: Pick<Redis, "multi" | "get" | "del">) => ({
  /** Eight digits. Replaces the previous code. */
  async issue(userId: string): Promise<string> {
    const code = String(randomInt(100_000_000)).padStart(8, "0");
    const results = await redis.multi().set(codeKey(userId), code, "EX", CODE_SECONDS).del(triesKey(userId)).exec();
    const failed = results?.find(([error]) => error)?.[0];
    if (!results || failed) throw failed ?? new Error("No answer from Redis");
    return code;
  },

  /** A code works once, and only a few wrong ones are allowed, so it cannot be guessed. */
  async redeem(userId: string, code: string): Promise<boolean> {
    const results = await redis.multi().incr(triesKey(userId)).expire(triesKey(userId), CODE_SECONDS).exec();
    const [error, tries] = results?.[0] ?? [new Error("No answer from Redis")];
    if (error) throw error;
    if ((tries as number) > MAX_TRIES) return false;
    if ((await redis.get(codeKey(userId))) !== code) return false;
    return (await redis.del(codeKey(userId))) === 1;
  },
});
