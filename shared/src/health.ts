import { errorFields, type Logger } from "./logger";

export interface Dependencies {
  prisma: { $queryRaw(query: TemplateStringsArray): PromiseLike<unknown> };
  redis: { ping(): Promise<unknown> };
}

export interface HealthReport {
  ready: boolean;
  checks: { database: "ok" | "error"; redis: "ok" | "error" };
}

function withTimeout<T>(work: PromiseLike<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/** Checks PostgreSQL and Redis in parallel. Never throws. */
export async function checkHealth(
  { prisma, redis }: Dependencies,
  logger: Logger,
  timeoutMs = 3_000
): Promise<HealthReport> {
  const check = async (dependency: string, run: () => PromiseLike<unknown>) => {
    try {
      await withTimeout(run(), timeoutMs);
      return "ok" as const;
    } catch (error) {
      logger.error("dependency_check_failed", { dependency, ...errorFields(error) });
      return "error" as const;
    }
  };

  const [database, redisStatus] = await Promise.all([
    check("database", () => prisma.$queryRaw`SELECT 1`),
    check("redis", () => redis.ping()),
  ]);
  return {
    ready: database === "ok" && redisStatus === "ok",
    checks: { database, redis: redisStatus },
  };
}
