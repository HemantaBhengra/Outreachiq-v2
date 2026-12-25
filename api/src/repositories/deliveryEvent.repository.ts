import type { PrismaClient } from "@outreachiq/shared/prisma";

// A webhook can arrive before the worker has saved that the email was accepted,
// and after a crash it can settle a delivery whose result was unknown. A cancelled one can have been sent
// by an earlier attempt that seemed to fail.
const unsettled = ["PENDING" as const, "QUEUED" as const, "PROCESSING" as const, "ACCEPTED" as const, "UNKNOWN" as const, "CANCELLED" as const];

/** Events can arrive in any order, so each one lists the states it may change. */
const changes = {
  "email.delivered": { from: unsettled, status: "DELIVERED" as const },
  // Some servers accept an email first and bounce it later.
  "email.bounced": { from: [...unsettled, "DELIVERED" as const], status: "BOUNCED" as const },
  "email.failed": { from: unsettled, status: "FAILED" as const },
  "email.suppressed": { from: unsettled, status: "SUPPRESSED" as const },
  // The email was delivered, so a complaint does not change the status.
  "email.complained": null,
};
export type EventType = keyof typeof changes;
export const eventTypes = Object.keys(changes) as [EventType, ...EventType[]];

export interface DeliveryEventInput {
  providerEventId: string;
  type: EventType;
  occurredAt: Date;
  deliveryId: string;
  messageId: string;
  error?: string;
}

export type DeliveryEventRepository = ReturnType<typeof createDeliveryEventRepository>;

export const createDeliveryEventRepository = (prisma: PrismaClient) => ({
  /** Saves the event and applies it, both or neither. */
  record: ({ providerEventId, type, occurredAt, deliveryId, messageId, error }: DeliveryEventInput) =>
    prisma.$transaction(async (tx): Promise<"applied" | "ignored" | "duplicate" | "not_found"> => {
      if (!(await tx.emailDelivery.findUnique({ where: { id: deliveryId }, select: { id: true } }))) {
        return "not_found";
      }
      // The unique event ID stops a repeated webhook here.
      const { count } = await tx.deliveryEvent.createMany({
        data: { providerEventId, deliveryId, type, occurredAt },
        skipDuplicates: true,
      });
      if (count === 0) return "duplicate";

      const change = changes[type];
      if (!change) return "ignored";
      const updated = await tx.emailDelivery.updateMany({
        where: {
          id: deliveryId,
          status: { in: change.from },
          // Not an old event about a message that has been sent again since.
          OR: [{ providerMessageId: null }, { providerMessageId: messageId }, { status: "PROCESSING" }],
        },
        data: {
          status: change.status,
          providerMessageId: messageId,
          lastError: error ?? null,
          failedAt: change.status === "FAILED" ? new Date() : null,
        },
      });
      return updated.count === 1 ? "applied" : "ignored";
    }),
});
