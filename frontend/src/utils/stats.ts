import type { DeliveryStats } from "../types/api";

/** Emails the provider took. This says nothing about whether they arrived. */
export const sentCount = (stats: DeliveryStats) => stats.accepted + stats.delivered + stats.bounced;

export const waitingCount = (stats: DeliveryStats) => stats.pending + stats.queued + stats.processing;

/** Null when there is nothing to divide by, which is different from 0%. */
const rate = (part: number, whole: number) => (whole === 0 ? null : part / whole);

export const rates = (stats: DeliveryStats) => ({
  delivered: rate(stats.delivered, sentCount(stats)),
  bounced: rate(stats.bounced, sentCount(stats)),
  failed: rate(stats.failed, sentCount(stats) + stats.failed),
});
