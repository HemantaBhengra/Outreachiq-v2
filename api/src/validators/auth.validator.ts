import { z } from "zod";
import { MAX_PASSWORD_BYTES } from "../utils/password";
import { emailField, lineField } from "./common";

const newPassword = z
  .string()
  .min(10, "Must be at least 10 characters")
  .refine((value) => Buffer.byteLength(value) <= MAX_PASSWORD_BYTES, `Must be at most ${MAX_PASSWORD_BYTES} bytes`);

export const registerSchema = z.object({ name: lineField(100), email: emailField, password: newPassword });

export const forgotPasswordSchema = z.object({ email: emailField });

export const resetPasswordSchema = z.object({ token: z.string().min(1).max(200), password: newPassword });

/** Spaces are allowed, because people copy them along. */
export const verifyEmailSchema = z.strictObject({
  code: z
    .string()
    .max(20)
    .transform((value) => value.replace(/\s/g, ""))
    .refine((value) => /^\d{8}$/.test(value), "Enter the 8 digits from the email"),
});

// The length rules are not repeated here: a wrong password is simply wrong.
export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Required"),
});

/** The email stays fixed: a new address would first have to be verified. */
export const profileSchema = z.strictObject({ name: lineField(100) });

export type ProfileInput = z.output<typeof profileSchema>;
export type RegisterInput = z.output<typeof registerSchema>;
export type ResetPasswordInput = z.output<typeof resetPasswordSchema>;
export type LoginInput = z.output<typeof loginSchema>;
