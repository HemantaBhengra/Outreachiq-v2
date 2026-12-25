import { errorFields, type Logger } from "@outreachiq/shared/logger";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { AppError } from "../utils/errors";

export const notFound: RequestHandler = () => {
  throw new AppError(404, "NOT_FOUND", "Route not found");
};

/** Express and express.json() report bad input as errors with a 4xx status. */
function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) return error;
  const { type, status } = (error ?? {}) as { type?: unknown; status?: unknown };
  switch (type) {
    case "entity.parse.failed":
      return new AppError(400, "INVALID_JSON", "Request body is not valid JSON");
    case "entity.too.large":
      return new AppError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
    default:
      // For example an unknown charset, or a broken %-code in the path.
      return typeof status === "number" && status >= 400 && status < 500
        ? new AppError(status, "BAD_REQUEST", "The request could not be read")
        : undefined;
  }
}

/** Every error response has the same shape. Unexpected errors are logged, not shown. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _req, res, next) => {
    // Too late to send an error response; Express closes the connection.
    if (res.headersSent) return next(error);

    const appError = toAppError(error);
    const cause = appError?.cause ?? error;
    if (!appError || appError.cause) {
      logger.error(appError ? "dependency_error" : "unhandled_error", {
        requestId: res.locals.requestId,
        ...errorFields(cause),
        stack: cause instanceof Error ? cause.stack : undefined,
      });
    }

    const { status, code, message, details } =
      appError ?? new AppError(500, "INTERNAL_ERROR", "Something went wrong");
    res.status(status).json({ error: { code, message, details } });
  };
}
