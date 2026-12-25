import { z } from "zod";
import { MAX_PASSWORD_BYTES } from "../utils/password";
import { emailField, lineField } from "./common";

export const registerSchema = z.object({
  name: lineField(100),
  email: emailField,
  password: z
    .string()
    .min(10, "Must be at least 10 characters")
    .refine(
      (value) => Buffer.byteLength(value) <= MAX_PASSWORD_BYTES,
      `Must be at most ${MAX_PASSWORD_BYTES} bytes`
    ),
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
export type LoginInput = z.output<typeof loginSchema>;
