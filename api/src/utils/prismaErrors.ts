const hasCode = (error: unknown, code: string) => (error as { code?: unknown } | null)?.code === code;

/** A unique index refused the write. */
export const isDuplicate = (error: unknown) => hasCode(error, "P2002");

/** A foreign key points at a row that no longer exists. */
export const isMissingReference = (error: unknown) => hasCode(error, "P2003");

/** update() or delete() matched no row. */
export const isNotFound = (error: unknown) => hasCode(error, "P2025");
