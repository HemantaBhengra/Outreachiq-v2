import { Router } from "express";
import { createCampaignController } from "../controllers/campaign.controller";
import type { CampaignService } from "../services/campaign.service";

/** Mounted behind authenticate(). */
export function campaignRoutes(campaigns: CampaignService): Router {
  const controller = createCampaignController(campaigns);
  const router = Router();
  router.route("/").get(controller.list).post(controller.create);
  router.route("/:id").get(controller.get).patch(controller.update).delete(controller.remove);
  router
    .route("/:id/recipients")
    .get(controller.listRecipients)
    .post(controller.addRecipients)
    .delete(controller.removeRecipients);
  router.post("/:id/launch", controller.launch);
  router.get("/:id/analytics", controller.analytics);
  return router;
}
