import { workerDatabaseUrl } from "./workerDatabase";

// Runs before each integration test file is loaded. Separate databases and
// Redis indexes let files run in parallel without seeing each other's data.
const worker = Number(process.env.VITEST_POOL_ID);
process.env.DATABASE_URL = workerDatabaseUrl(process.env.DATABASE_URL!, worker);
const redisUrl = new URL(process.env.REDIS_URL!);
redisUrl.pathname = `/${worker}`;
process.env.REDIS_URL = redisUrl.href;
