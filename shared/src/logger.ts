const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 } as const;

export type LogLevel = keyof typeof LEVELS;
export type LogFields = Record<string, unknown>;

export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
  /** Returns a logger that adds the given fields (such as a job ID) to every line. */
  child(fields: LogFields): Logger;
}

interface LoggerOptions {
  service: string;
  level?: LogLevel;
  write?: (line: string) => void;
}

/** Writes one JSON object per line, which log tools can search by field. */
export function createLogger({
  service,
  level = "info",
  write = (line) => process.stdout.write(`${line}\n`),
}: LoggerOptions): Logger {
  const build = (base: LogFields): Logger => {
    const log = (lineLevel: LogLevel) => (event: string, fields: LogFields = {}) => {
      if (LEVELS[lineLevel] < LEVELS[level]) return;
      const standard = { time: new Date().toISOString(), level: lineLevel, service, event };
      // Listed first so lines are easy to read, and last so fields cannot replace them.
      write(JSON.stringify({ ...standard, ...base, ...fields, ...standard }));
    };
    return {
      debug: log("debug"),
      info: log("info"),
      warn: log("warn"),
      error: log("error"),
      child: (fields) => build({ ...base, ...fields }),
    };
  };
  return build({});
}

/** Picks the loggable parts of an unknown thrown value. */
export function errorFields(error: unknown): LogFields {
  if (!(error instanceof Error)) return { errorName: "NonError" };
  const code = (error as { code?: unknown }).code;
  return {
    errorName: error.name,
    errorMessage: error.message,
    ...(typeof code === "string" ? { errorCode: code } : {}),
  };
}
