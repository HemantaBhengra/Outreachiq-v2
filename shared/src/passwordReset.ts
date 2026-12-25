import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Redis } from "./redis";

const TOKEN_SECONDS = 60 * 60;
const MAX_REQUESTS_PER_HOUR = 3;

const tokenKey = (userId: string) => `auth:reset:${userId}`;
const requestsKey = (userId: string) => `auth:reset-requests:${userId}`;
const hash = (secret: string) => createHash("sha256").update(secret).digest();

/**
 * One-time links for choosing a new password. Redis holds only a hash, so
 * reading Redis is not enough to take over an account. A new link replaces the
 * previous one.
 */
export const createPasswordResets = (redis: Pick<Redis, "multi" | "set" | "get" | "del">) => ({
  /** False when this account asked too often, so nobody can flood an inbox. */
  async allowRequest(userId: string): Promise<boolean> {
    const key = requestsKey(userId);
    const results = await redis.multi().incr(key).expire(key, 60 * 60, "NX").exec();
    const [error, count] = results?.[0] ?? [new Error("No answer from Redis")];
    if (error) throw error;
    return (count as number) <= MAX_REQUESTS_PER_HOUR;
  },

  async issue(userId: string): Promise<string> {
    const secret = randomBytes(32).toString("base64url");
    await redis.set(tokenKey(userId), hash(secret).toString("hex"), "EX", TOKEN_SECONDS);
    return `${userId}.${secret}`;
  },

  /** The user the token belongs to, or null. A token works once. */
  async redeem(token: string): Promise<string | null> {
    const [userId = "", secret = ""] = token.split(".");
    const stored = await redis.get(tokenKey(userId));
    if (!stored || !timingSafeEqual(Buffer.from(stored, "hex"), hash(secret))) return null;
    // Of several simultaneous uses, only one deletes the key.
    return (await redis.del(tokenKey(userId))) === 1 ? userId : null;
  },
});
