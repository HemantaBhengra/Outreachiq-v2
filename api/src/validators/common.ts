import { z } from "zod";
import { AppError, notFoundError } from "../utils/errors";

/** Validates client input. Throws a 400 that lists each invalid field. */
export function parseInput<Schema extends z.ZodType>(schema: Schema, input: unknown): z.output<Schema> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new AppError(
    400,
    "VALIDATION_ERROR",
    "Some fields are invalid",
    result.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }))
  );
}

/** Trimmed and lowercased, so "Ann@Example.com" and "ann@example.com" are one address. */
export const emailField = z.string().trim().toLowerCase().max(254).pipe(z.email());

const hasControlCharacter = (value: string) => /\p{Cc}/u.test(value);

/** Required single-line text. Control characters are refused: PostgreSQL rejects NUL. */
export const lineField = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Required")
    .max(max)
    .refine((value) => !hasControlCharacter(value), "Must not contain control characters");

/** Required text that may contain line breaks and tabs. */
export const textField = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => value.trim() !== "", "Required")
    .refine(
      (value) => !hasControlCharacter(value.replace(/[\r\n\t]/g, "")),
      "Must not contain control characters"
    );

export const idField = z.string().regex(/^[a-z0-9]{1,40}$/i, "Invalid ID");

/** Reads the :id route parameter. An impossible ID is simply not found. */
export function parseId(params: { id?: unknown }, what: string): string {
  const result = idField.safeParse(params.id);
  if (!result.success) throw notFoundError(what);
  return result.data;
}

export const pageFields = {
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};

export const pageSchema = z.object(pageFields);

export type PageInput = z.output<typeof pageSchema>;

export const hasAnyField = (value: object) => Object.keys(value).length > 0;
