import { usedToday } from "@outreachiq/shared/dailyLimit";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import { Router } from "express";
import { getAuth } from "../middleware/authenticate";
import { toDeliveryStats } from "../utils/deliveryStats";

/** Mounted behind authenticate(). Every number is counted from stored rows. */
export function analyticsRoutes(prisma: PrismaClient, dailyLimit: number): Router {
  const router = Router();
  router.get("/overview", async (req, res) => {
    const { userId } = getAuth(req);
    const [campaigns, recipients, groups, used] = await Promise.all([
      prisma.campaign.count({ where: { userId } }),
      prisma.recipient.count({ where: { userId } }),
      prisma.emailDelivery.groupBy({ by: ["status"], where: { campaign: { userId } }, _count: true }),
      usedToday(prisma, userId),
    ]);
    res.json({ campaigns, recipients, deliveries: toDeliveryStats(groups), today: { used, limit: dailyLimit } });
  });
  return router;
}
