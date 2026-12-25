import { isAxiosError } from "axios";

interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export const apiError = (error: unknown): ApiErrorBody["error"] | undefined =>
  isAxiosError<ApiErrorBody>(error) ? error.response?.data?.error : undefined;

/** Text that can be shown to the user. */
export function errorMessage(error: unknown): string {
  const known = apiError(error);
  if (known) return known.message;
  if (isAxiosError(error)) return "The server cannot be reached. Check your connection and try again.";
  return "Something went wrong. Try again.";
}

/** The invalid fields from a VALIDATION_ERROR response. */
export function fieldErrors(error: unknown): { field: string; message: string }[] {
  const known = apiError(error);
  return known?.code === "VALIDATION_ERROR" && Array.isArray(known.details) ? known.details : [];
}
