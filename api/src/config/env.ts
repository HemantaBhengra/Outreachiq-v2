import { commonEnvSchema, parseEnv, secretField } from "@outreachiq/shared/env";
import { z } from "zod";

const corsOrigins = z
  .string()
  .default("")
  .transform((value) => value.split(",").map((origin) => origin.trim()).filter(Boolean))
  .refine(
    (origins) => origins.every((origin) => URL.canParse(origin) && new URL(origin).origin === origin),
    "must be a comma-separated list of exact origins, such as http://localhost:5173"
  );

const apiEnvSchema = commonEnvSchema.extend({
  API_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  CORS_ORIGINS: corsOrigins,
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  JWT_SECRET: secretField,
  UNSUBSCRIBE_SECRET: secretField,
  // Without it the webhook route does not exist.
  RESEND_WEBHOOK_SECRET: z
    .string()
    .regex(/^whsec_[A-Za-z0-9+/]+=*$/, "must be the signing secret from Resend, starting with whsec_")
    .optional(),
  JWT_TTL_MINUTES: z.coerce.number().int().min(1).max(1_440).default(60),
});

export type ApiConfig = z.output<typeof apiEnvSchema>;

export const loadApiConfig = (env: NodeJS.ProcessEnv): ApiConfig => parseEnv(apiEnvSchema, env);
