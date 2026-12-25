import type { PrismaClient } from "@outreachiq/shared/prisma";

type DeliveryStatus = Awaited<ReturnType<PrismaClient["emailDelivery"]["findFirstOrThrow"]>>["status"];

const emptyStats = {
  total: 0,
  pending: 0,
  queued: 0,
  processing: 0,
  accepted: 0,
  delivered: 0,
  bounced: 0,
  failed: 0,
  suppressed: 0,
  unknown: 0,
  cancelled: 0,
};
export type DeliveryStats = typeof emptyStats;

/** Turns the rows of a GROUP BY on status into one object, with zeros for the rest. */
export function toDeliveryStats(groups: { status: DeliveryStatus; _count: number }[]): DeliveryStats {
  const stats = { ...emptyStats };
  for (const { status, _count } of groups) {
    stats[status.toLowerCase() as Lowercase<DeliveryStatus>] = _count;
    stats.total += _count;
  }
  return stats;
}
