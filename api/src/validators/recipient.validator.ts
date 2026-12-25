import { z } from "zod";
import { emailField, hasAnyField, idField, lineField, pageFields } from "./common";

// Strict objects refuse unknown fields, so a client that sends "status" or
// "userId" gets a clear error instead of being silently ignored.
export const recipientSchema = z.strictObject({ name: lineField(100), email: emailField });

/** A larger file is sent in several requests. */
export const recipientImportSchema = z.strictObject({
  recipients: z.array(recipientSchema).min(1).max(1_000),
  /** Everyone in the file joins this group. */
  groupId: idField.optional(),
});

export const recipientUpdateSchema = recipientSchema
  .partial()
  .refine(hasAnyField, "Provide at least one field to change");

export const recipientListSchema = z.object({
  ...pageFields,
  search: lineField(200).or(z.literal("")).optional(),
  groupId: idField.or(z.literal("")).optional(),
});

export type RecipientInput = z.output<typeof recipientSchema>;
export type RecipientUpdate = z.output<typeof recipientUpdateSchema>;
export type RecipientListInput = z.output<typeof recipientListSchema>;
