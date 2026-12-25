import { isIPv6 } from "node:net";
import type { Redis } from "@outreachiq/shared/redis";
import type { RequestHandler } from "express";
import { getAuth } from "./authenticate";
import { AppError, serviceUnavailable } from "../utils/errors";

/**
 * One IPv6 customer controls a whole /64 network and could use a new address
 * for every request, so the limit applies to the first 64 bits.
 */
export function clientKey(ip: string): string {
  if (!isIPv6(ip)) return ip;
  const mappedIpv4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mappedIpv4) return mappedIpv4;

  const [head = "", tail] = ip.split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const tailGroups = tail ? tail.split(":") : [];
    while (groups.length + tailGroups.length < 8) groups.push("0");
    groups.push(...tailGroups);
  }
  return groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(":");
}

interface RateLimitOptions {
  redis: Redis;
  name: string;
  max: number;
  windowSeconds: number;
  /** Counts per signed-in user instead of per network address. */
  perUser?: boolean;
}

/**
 * Allows `max` requests per client in each fixed window. Counting in Redis
 * keeps the limit correct when several API processes run.
 */
export function rateLimit({ redis, name, max, windowSeconds, perUser }: RateLimitOptions): RequestHandler {
  return async (req, res, next) => {
    const key = `rate-limit:${name}:${perUser ? getAuth(req).userId : clientKey(req.ip ?? "unknown")}`;
    // One transaction, so a crash cannot leave a counter that never expires.
    // NX sets the expiry only for the first request of a window.
    const results = await redis
      .multi()
      .incr(key)
      .expire(key, windowSeconds, "NX")
      .ttl(key)
      .exec()
      .catch((error: unknown) => {
        throw serviceUnavailable(error);
      });
    const [count, , secondsLeft] = (results ?? []).map(([error, value]) => {
      if (error) throw serviceUnavailable(error);
      return value as number;
    });

    if (count === undefined || count > max) {
      res.setHeader("Retry-After", Math.max(1, secondsLeft ?? windowSeconds));
      throw new AppError(429, "RATE_LIMITED", "Too many attempts. Try again later.");
    }
    next();
  };
}
