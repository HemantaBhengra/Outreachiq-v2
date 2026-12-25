import { randomUUID } from "node:crypto";
import type { Logger } from "@outreachiq/shared/logger";
import type { RequestHandler } from "express";

/**
 * Gives each request an ID, returned as X-Request-Id, and logs the result.
 * Only the path is logged: query strings can hold unsubscribe tokens.
 */
export function requestLogger(logger: Logger): RequestHandler {
  return (req, res, next) => {
    const startedAt = performance.now();
    const path = req.path;
    res.locals.requestId = randomUUID();
    res.setHeader("X-Request-Id", res.locals.requestId);

    res.once("finish", () => {
      logger[res.statusCode >= 500 ? "error" : "info"]("http_request", {
        requestId: res.locals.requestId,
        method: req.method,
        path,
        status: res.statusCode,
        durationMs: Math.round(performance.now() - startedAt),
      });
    });
    next();
  };
}
