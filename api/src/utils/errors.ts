/** An expected failure whose message is safe to show to the client. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    options?: ErrorOptions
  ) {
    super(message, options);
    this.name = "AppError";
  }
}

/** Also used for records of other users, so an ID never reveals that a record exists. */
export const notFoundError = (what: string) => new AppError(404, "NOT_FOUND", `${what} not found`);

/** Redis is down. The original error is logged but not shown to the client. */
export const serviceUnavailable = (cause: unknown) =>
  new AppError(503, "SERVICE_UNAVAILABLE", "The service is temporarily unavailable", undefined, { cause });
