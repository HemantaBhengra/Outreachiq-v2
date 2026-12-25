import { commonEnvSchema, parseEnv, secretField } from "@outreachiq/shared/env";
import { z } from "zod";

const settings = commonEnvSchema.extend({
  // Real email is sent only when this is set to "resend" on purpose.
  EMAIL_PROVIDER: z.enum(["simulated", "resend"]).default("simulated"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z
    .string()
    .regex(/^([^<>\r\n]+ <[^\s<>@]+@[^\s<>@]+>|[^\s<>@]+@[^\s<>@]+)$/, "must be an address or Name <address>")
    .optional(),
  UNSUBSCRIBE_SECRET: secretField,
  // Where recipients reach the API. Used in unsubscribe links.
  PUBLIC_API_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:3000"),
  // The web app. Used in password reset links.
  PUBLIC_WEB_URL: z.url({ protocol: /^https?$/ }).default("http://localhost:5173"),
  SIMULATED_DELAY_MS: z.coerce.number().int().min(0).max(60_000).default(200),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(100).default(5),
  // One limit for all workers together. Match it to the provider's limit.
  EMAILS_PER_SECOND: z.coerce.number().int().min(1).max(1_000).default(10),
  RETRY_DELAY_SECONDS: z.coerce.number().min(0.01).max(900).default(30),
  // Must be longer than one send can take, or a slow send looks like a crash.
  STUCK_AFTER_SECONDS: z.coerce.number().min(30).max(3_600).default(120),
  SWEEP_INTERVAL_SECONDS: z.coerce.number().min(0.1).max(3_600).default(30),
});

const workerEnvSchema = settings.superRefine((env, context) => {
  const require = (condition: boolean, name: string, message: string) => {
    if (!condition) context.addIssue({ code: "custom", path: [name], message });
  };
  if (env.EMAIL_PROVIDER === "resend") {
    require(!!env.RESEND_API_KEY, "RESEND_API_KEY", "is required when EMAIL_PROVIDER is resend");
    require(!!env.EMAIL_FROM, "EMAIL_FROM", "is required when EMAIL_PROVIDER is resend");
  }
  if (env.NODE_ENV === "production") {
    // Mail apps ignore one-click unsubscribe links without HTTPS.
    require(env.PUBLIC_API_URL.startsWith("https:"), "PUBLIC_API_URL", "must use https in production");
    require(env.PUBLIC_WEB_URL.startsWith("https:"), "PUBLIC_WEB_URL", "must use https in production");
  }
});

export type WorkerConfig = z.output<typeof workerEnvSchema>;

export const loadWorkerConfig = (env: NodeJS.ProcessEnv): WorkerConfig =>
  parseEnv(workerEnvSchema, env);
