export interface User {
  id: string;
  name: string;
  email: string;
  /** Null until the user has confirmed the address. Nothing can be sent before that. */
  emailVerifiedAt: string | null;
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
  groups: { id: string; name: string }[];
  createdAt: string;
  updatedAt: string;
}

export interface Group {
  id: string;
  name: string;
  recipientCount: number;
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
  cancelled: number;
}

export type CampaignStatus = "DRAFT" | "SCHEDULED" | "QUEUED" | "PROCESSING" | "COMPLETED" | "FAILED" | "STOPPED";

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
