import { placeholderError } from "@outreachiq/shared/personalize";
import { z } from "zod";
import { hasAnyField, idField, lineField, pageFields, textField } from "./common";

const withPlaceholders = (field: z.ZodType<string, string>) =>
  field.superRefine((value, context) => {
    const message = placeholderError(value);
    if (message) context.addIssue({ code: "custom", message });
  });

export const campaignSchema = z.strictObject({
  name: lineField(100),
  subject: withPlaceholders(lineField(200)),
  body: withPlaceholders(textField(50_000)),
});

export const campaignUpdateSchema = campaignSchema
  .partial()
  .refine(hasAnyField, "Provide at least one field to change");

export const campaignListSchema = z.object({
  ...pageFields,
  status: z.enum(["DRAFT", "SCHEDULED", "QUEUED", "PROCESSING", "COMPLETED", "FAILED", "STOPPED"]).optional(),
});

const YEAR_MS = 365 * 24 * 60 * 60 * 1_000;

export const scheduleSchema = z.strictObject({
  sendAt: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .refine((date) => date.getTime() > Date.now(), "Choose a time in the future")
    .refine((date) => date.getTime() < Date.now() + YEAR_MS, "Choose a time within one year"),
});

const uniqueIds = (max: number) =>
  z.array(idField).min(1).max(max).transform((ids) => [...new Set(ids)]);

export const addRecipientsSchema = z.strictObject({ recipientIds: uniqueIds(1_000) });

export const addGroupSchema = z.strictObject({ groupId: idField });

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
