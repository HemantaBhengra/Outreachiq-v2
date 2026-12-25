import { z } from "zod";
import { hasAnyField, idField, lineField, pageFields, textField } from "./common";

export const campaignSchema = z.strictObject({
  name: lineField(100),
  subject: lineField(200),
  body: textField(50_000),
});

export const campaignUpdateSchema = campaignSchema
  .partial()
  .refine(hasAnyField, "Provide at least one field to change");

export const campaignListSchema = z.object({
  ...pageFields,
  status: z.enum(["DRAFT", "QUEUED", "PROCESSING", "COMPLETED", "FAILED"]).optional(),
});

const uniqueIds = (max: number) =>
  z.array(idField).min(1).max(max).transform((ids) => [...new Set(ids)]);

export const addRecipientsSchema = z.strictObject({ recipientIds: uniqueIds(1_000) });

/** ?recipientId=a&recipientId=b arrives as an array, a single value as a string. */
export const removeRecipientsSchema = z.object({
  recipientId: z.preprocess(
    (value) => (typeof value === "string" ? [value] : value),
    uniqueIds(100)
  ),
});

export type CampaignInput = z.output<typeof campaignSchema>;
export type CampaignUpdate = z.output<typeof campaignUpdateSchema>;
export type CampaignListInput = z.output<typeof campaignListSchema>;
