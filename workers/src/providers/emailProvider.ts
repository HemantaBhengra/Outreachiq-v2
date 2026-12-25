export interface EmailMessage {
  to: string;
  /** Where an answer goes. Without it, answers go to the sender address. */
  replyTo?: string;
  subject: string;
  text: string;
  headers: Record<string, string>;
  /** Returned in webhooks, so an event can be matched to its delivery. */
  tags: { delivery_id: string; user_id: string };
  /** The same for every attempt, so a provider can recognise a repeated request. */
  idempotencyKey: string;
  /** Aborts when the send has taken too long. */
  signal: AbortSignal;
}

/** The worker knows only this interface, never which provider is behind it. */
export interface EmailProvider {
  readonly name: string;
  /**
   * How long the provider remembers an idempotency key. Within this time,
   * repeating a request cannot send a second email.
   */
  readonly idempotencyWindowMs: number;
  /**
   * Resolves when the provider has accepted the email, which is not proof of
   * delivery. Throws EmailRejectedError when trying again cannot help; any other
   * error is treated as temporary.
   */
  send(message: EmailMessage): Promise<{ messageId: string }>;
}

/** The provider refused this email for good, for example an invalid address. */
export class EmailRejectedError extends Error {
  override name = "EmailRejectedError";
}
