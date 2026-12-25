import type { Redis } from "@outreachiq/shared/redis";
import { type RequestHandler, Router } from "express";
import { createCampaignController } from "../controllers/campaign.controller";
import { rateLimit } from "../middleware/rateLimit";
import type { CampaignService } from "../services/campaign.service";

interface CampaignRouteOptions {
  redis: Redis;
  /** Refuses users who have not confirmed their address. */
  verified: RequestHandler;
}

/** Mounted behind authenticate(). */
export function campaignRoutes(campaigns: CampaignService, { redis, verified }: CampaignRouteOptions): Router {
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
  router.post("/:id/test", verified, testLimit, controller.sendTest);
  router.route("/:id/schedule").post(verified, controller.schedule).delete(controller.unschedule);
  router.post("/:id/launch", verified, controller.launch);
  router.post("/:id/stop", controller.stop);
  router.post("/:id/groups", controller.addGroup);
  router.get("/:id/analytics", controller.analytics);
  return router;
}
