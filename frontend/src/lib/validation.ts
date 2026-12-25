import { placeholderError } from "@outreachiq/shared/personalize";
import { zodResolver } from "@hookform/resolvers/zod";
import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import * as z from "zod";
import { fieldErrors } from "./errors";

export { zodResolver };

// Zod can speed itself up by generating code, which our Content-Security-Policy
// forbids. Without this it tries, and the browser reports a violation.
z.config({ jitless: true });

// The same limits as the API. The API always checks again; these only give
// faster answers.
const line = (max: number) =>
  z
    .string().trim().min(1, "Required").max(max, `At most ${max} characters`)
    .refine((value) => !/\p{Cc}/u.test(value), "Must not contain control characters");
const email = z.string().trim().pipe(z.email("Enter a valid email address"));

export const loginSchema = z.object({ email, password: z.string().min(1, "Required") });

const password = z
  .string()
  .min(10, "At least 10 characters")
  .refine((value) => new TextEncoder().encode(value).length <= 72, "This password is too long");

export const registerSchema = z.object({ name: line(100), email, password });

export const forgotPasswordSchema = z.object({ email });

export const newPasswordSchema = z.object({ password });

export const nameSchema = z.object({ name: line(100) });

export const recipientSchema = z.object({ name: line(100), email });

const withPlaceholders = (field: z.ZodType<string, string>) =>
  field.superRefine((value, context) => {
    const message = placeholderError(value);
    if (message) context.addIssue({ code: "custom", message });
  });

export const campaignSchema = z.object({
  name: line(100),
  subject: withPlaceholders(line(200)),
  body: withPlaceholders(
    z
      .string()
      .max(50_000, "At most 50,000 characters")
      .refine((value) => value.trim() !== "", "Required")
  ),
});

/** Shows the API's own field errors next to the fields. */
export function applyFieldErrors<Values extends FieldValues>(error: unknown, setError: UseFormSetError<Values>) {
  for (const { field, message } of fieldErrors(error)) setError(field as Path<Values>, { message });
}
