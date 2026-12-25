import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// loadEnvFile keeps variables that are already set, so tests can override .env.
if (existsSync("../.env")) process.loadEnvFile("../.env");

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Optional here because generating the client needs no database.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
