export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface Session {
  user: User;
  token: string;
}

export interface Page<Item> {
  data: Item[];
  pagination: { page: number; pageSize: number; total: number };
}

export interface Recipient {
  id: string;
  name: string;
  email: string;
  status: "SUBSCRIBED" | "SUPPRESSED";
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryStats {
  total: number;
  pending: number;
  queued: number;
  processing: number;
  accepted: number;
  delivered: number;
  bounced: number;
  failed: number;
  suppressed: number;
  unknown: number;
}

export type CampaignStatus = "DRAFT" | "SCHEDULED" | "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED";

export interface CampaignSummary {
  id: string;
  name: string;
  subject: string;
  status: CampaignStatus;
  recipientCount: number;
  deliveries: DeliveryStats;
  scheduledAt: string | null;
  /** Why a scheduled launch did not happen. */
  scheduleError: string | null;
  launchedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Campaign extends CampaignSummary {
  body: string;
}

export interface LaunchResult {
  campaignId: string;
  status: "QUEUED";
  deliveries: number;
  suppressed: number;
}

export interface DeadLetter {
  id: string;
  campaignId: string;
  campaignName: string;
  recipientEmail: string;
  status: "FAILED" | "UNKNOWN";
  attemptCount: number;
  lastError: string | null;
  failedAt: string | null;
}

export interface Overview {
  campaigns: number;
  recipients: number;
  deliveries: DeliveryStats;
  /** Emails counted against the daily limit. The day changes at midnight UTC. */
  today: { used: number; limit: number };
}
