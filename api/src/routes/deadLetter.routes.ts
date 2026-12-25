import { Router } from "express";
import { createDeadLetterController } from "../controllers/deadLetter.controller";
import type { DeadLetterService } from "../services/deadLetter.service";

/** Mounted behind authenticate(). */
export function deadLetterRoutes(deadLetters: DeadLetterService): Router {
  const controller = createDeadLetterController(deadLetters);
  const router = Router();
  router.get("/", controller.list);
  router.post("/:id/retry", controller.retry);
  return router;
}
