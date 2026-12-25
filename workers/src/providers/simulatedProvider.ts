import { setTimeout as sleep } from "node:timers/promises";
import { type EmailProvider, EmailRejectedError } from "./emailProvider";

/**
 * Pretends to send and never uses the network. The address decides the result:
 * ann+fail@example.com is refused for good, and ann+down@example.com always
 * gets a temporary error, so it uses every attempt.
 */
export const createSimulatedProvider = ({ delayMs }: { delayMs: number }): EmailProvider => ({
  name: "simulated",
  idempotencyWindowMs: 24 * 60 * 60 * 1_000,
  async send({ to, idempotencyKey, signal }) {
    await sleep(delayMs, undefined, { signal });
    if (/\+fail@/i.test(to)) throw new EmailRejectedError("Simulated rejection");
    if (/\+down@/i.test(to)) throw new Error("Simulated temporary error");
    return { messageId: `simulated-${idempotencyKey}` };
  },
});
