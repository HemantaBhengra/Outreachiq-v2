import { defineConfig } from "vitest/config";
import { TEST_WORKERS } from "./tests/workerDatabase";

// Tests never read .env. These defaults match compose.test.yaml; override them
// only with TEST_* variables.
const env = {
  NODE_ENV: "test",
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ??
    "postgresql://outreachiq_test:outreachiq_test@127.0.0.1:55433/outreachiq_test?schema=public",
  REDIS_URL: process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:56380",
  JWT_SECRET: "test-only-secret-with-at-least-32-characters",
  UNSUBSCRIBE_SECRET: "test-only-unsubscribe-secret-32-characters",
  // Base64 of a made-up value.
  RESEND_WEBHOOK_SECRET: "whsec_dGVzdC1vbmx5LXdlYmhvb2stc2VjcmV0",
  // High, so only the tests about the limit meet it.
  DAILY_EMAIL_LIMIT: "100000",
  EMAIL_PROVIDER: "simulated",
  RESEND_API_KEY: "",
};

export default defineConfig({
  test: {
    projects: [
      {
        // Fast tests with no external services.
        test: {
          name: "unit",
          include: ["{shared,api,workers,frontend}/tests/**/*.unit.test.ts", "tests/**/*.unit.test.ts"],
          env,
        },
      },
      {
        // Tests that need PostgreSQL and Redis. Each worker has its own database.
        test: {
          name: "integration",
          include: [
            "{shared,api,workers}/tests/**/*.integration.test.ts",
            "tests/**/*.integration.test.ts",
          ],
          env,
          globalSetup: ["tests/integrationSetup.ts"],
          setupFiles: ["tests/useWorkerDatabase.ts"],
          maxWorkers: TEST_WORKERS,
          testTimeout: 20_000,
        },
      },
      {
        // The whole app in a real browser. Not part of "npm test", because it
        // needs Edge or Chrome.
        test: {
          name: "e2e",
          include: ["tests/**/*.e2e.test.ts"],
          env,
          globalSetup: ["tests/integrationSetup.ts"],
          setupFiles: ["tests/useWorkerDatabase.ts"],
          testTimeout: 90_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
