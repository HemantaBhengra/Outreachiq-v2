import { checkHealth, type Dependencies } from "@outreachiq/shared/health";
import type { Logger } from "@outreachiq/shared/logger";
import { Router } from "express";

export function healthRoutes(dependencies: Dependencies, logger: Logger): Router {
  const router = Router();

  // Liveness: the process responds. A database outage must not trigger a restart.
  router.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Readiness: the API can do useful work right now.
  router.get("/ready", async (_req, res) => {
    const { ready, checks } = await checkHealth(dependencies, logger);
    res.status(ready ? 200 : 503).json({ status: ready ? "ready" : "unavailable", checks });
  });

  return router;
}
