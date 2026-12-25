import type { PrismaClient } from "@outreachiq/shared/prisma";
import { Router } from "express";
import { getAuth } from "../middleware/authenticate";
import { toDeliveryStats } from "../utils/deliveryStats";

/** Mounted behind authenticate(). Every number is counted from stored rows. */
export function analyticsRoutes(prisma: PrismaClient): Router {
  const router = Router();
  router.get("/overview", async (req, res) => {
    const { userId } = getAuth(req);
    const [campaigns, recipients, groups] = await Promise.all([
      prisma.campaign.count({ where: { userId } }),
      prisma.recipient.count({ where: { userId } }),
      prisma.emailDelivery.groupBy({ by: ["status"], where: { campaign: { userId } }, _count: true }),
    ]);
    res.json({ campaigns, recipients, deliveries: toDeliveryStats(groups) });
  });
  return router;
}
