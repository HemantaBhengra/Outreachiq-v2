import { Redis } from "ioredis";
import { errorFields, type Logger } from "./logger";

export type { Redis } from "ioredis";

/**
 * Creates a client without connecting; call connect() at startup.
 * A rediss:// URL turns on TLS with certificate verification.
 */
export function createRedis(url: string, logger: Logger): Redis {
  const redis = new Redis(url, {
    lazyConnect: true,
    connectTimeout: 5_000,
    // Fail a command after one reconnect attempt instead of making it wait.
    maxRetriesPerRequest: 1,
  });

  // ioredis reconnects by itself. Log only the first error of each outage.
  let outageLogged = false;
  redis.on("ready", () => {
    outageLogged = false;
    logger.info("redis_connected");
  });
  redis.on("error", (error) => {
    if (outageLogged) return;
    outageLogged = true;
    logger.error("redis_connection_error", errorFields(error));
  });
  return redis;
}
