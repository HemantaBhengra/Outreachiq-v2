import type { Redis } from "@outreachiq/shared/redis";
import { Router } from "express";
import { createCampaignController } from "../controllers/campaign.controller";
import { rateLimit } from "../middleware/rateLimit";
import type { CampaignService } from "../services/campaign.service";

/** Mounted behind authenticate(). */
export function campaignRoutes(campaigns: CampaignService, redis: Redis): Router {
  const controller = createCampaignController(campaigns);
  const router = Router();
  router.route("/").get(controller.list).post(controller.create);
  router.route("/:id").get(controller.get).patch(controller.update).delete(controller.remove);
  router
    .route("/:id/recipients")
    .get(controller.listRecipients)
    .post(controller.addRecipients)
    .delete(controller.removeRecipients);
  const testLimit = rateLimit({ redis, name: "test-email", max: 10, windowSeconds: 60 * 60, perUser: true });
  router.post("/:id/test", testLimit, controller.sendTest);
  router.route("/:id/schedule").post(controller.schedule).delete(controller.unschedule);
  router.post("/:id/launch", controller.launch);
  router.get("/:id/analytics", controller.analytics);
  return router;
}
