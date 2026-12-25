import { Router } from "express";
import { createRecipientController } from "../controllers/recipient.controller";
import type { RecipientService } from "../services/recipient.service";

/** Mounted behind authenticate(). */
export function recipientRoutes(recipients: RecipientService): Router {
  const controller = createRecipientController(recipients);
  const router = Router();
  router.route("/").get(controller.list).post(controller.create);
  router.post("/import", controller.importMany);
  router.route("/:id").get(controller.get).patch(controller.update).delete(controller.remove);
  return router;
}
