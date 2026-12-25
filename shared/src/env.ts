import { z } from "zod";

const urlWithProtocol = (...protocols: string[]) =>
  z.string().refine(
    (value) => URL.canParse(value) && protocols.includes(new URL(value).protocol),
    `must be a URL starting with ${protocols.map((protocol) => `${protocol}//`).join(" or ")}`
  );

export const secretField = z.string().min(32, "must be at least 32 characters");

/** Settings that both the API and the worker need. */
export const commonEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  DATABASE_URL: urlWithProtocol("postgresql:", "postgres:"),
  REDIS_URL: urlWithProtocol("redis:", "rediss:"),
});

/**
 * Validates environment variables once, at startup. Error messages name the
 * variable but never include its value, because the value may be a secret.
 */
export function parseEnv<Schema extends z.ZodType>(
  schema: Schema,
  env: NodeJS.ProcessEnv
): z.output<Schema> {
  // An empty value such as "LOG_LEVEL=" means "not set".
  const present = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""));
  const result = schema.safeParse(present);
  if (result.success) return result.data;

  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join(".")}: ${issue.message}`
  );
  throw new Error(`Invalid environment configuration:\n${problems.join("\n")}`);
}
