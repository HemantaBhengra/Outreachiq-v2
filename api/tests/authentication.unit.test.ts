import { createLogger } from "@outreachiq/shared/logger";
import request from "supertest";
import { expect, it } from "vitest";
import { type AppOptions, createApp } from "../src/app";
import { loadApiConfig } from "../src/config/env";

const app = createApp({
  config: loadApiConfig(process.env),
  logger: createLogger({ service: "api", write: () => {} }),
  prisma: {} as AppOptions["prisma"],
  redis: {} as AppOptions["redis"],
  queue: {} as AppOptions["queue"],
});

it.each([
  ["get", "/api/auth/me"],
  ["patch", "/api/auth/me"],
  ["post", "/api/auth/logout"],
  ["get", "/api/recipients"],
  ["post", "/api/recipients"],
  ["get", "/api/recipients/x"],
  ["patch", "/api/recipients/x"],
  ["delete", "/api/recipients/x"],
  ["get", "/api/campaigns"],
  ["post", "/api/campaigns"],
  ["get", "/api/campaigns/x"],
  ["patch", "/api/campaigns/x"],
  ["delete", "/api/campaigns/x"],
  ["get", "/api/campaigns/x/recipients"],
  ["post", "/api/campaigns/x/recipients"],
  ["delete", "/api/campaigns/x/recipients"],
  ["post", "/api/recipients/import"],
  ["post", "/api/campaigns/x/test"],
  ["post", "/api/campaigns/x/schedule"],
  ["delete", "/api/campaigns/x/schedule"],
  ["post", "/api/campaigns/x/launch"],
  ["post", "/api/campaigns/x/stop"],
  ["post", "/api/campaigns/x/groups"],
  ["post", "/api/auth/verification"],
  ["post", "/api/auth/verification/confirm"],
  ["get", "/api/groups"],
  ["post", "/api/groups"],
  ["patch", "/api/groups/x"],
  ["delete", "/api/groups/x"],
  ["post", "/api/groups/x/recipients"],
  ["delete", "/api/groups/x/recipients"],
  ["get", "/api/campaigns/x/analytics"],
  ["get", "/api/analytics/overview"],
  ["get", "/api/dead-letters"],
  ["post", "/api/dead-letters/x/retry"],
] as const)("%s %s needs a token", async (method, path) => {
  const response = await request(app)[method](path);
  expect([response.status, response.body.error?.code]).toEqual([401, "UNAUTHORIZED"]);
});
