import express, { Router } from "express";
import type { WebhookService } from "../services/webhook.service";

/**
 * Mounted before express.json(): the signature covers the exact bytes that were
 * sent, so the body must not be parsed first.
 */
export function webhookRoutes(webhooks: WebhookService): Router {
  const router = Router();
  router.post("/resend", express.raw({ type: () => true, limit: "1mb" }), async (req, res) => {
    await webhooks.receive({
      id: req.get("svix-id") ?? "",
      timestamp: req.get("svix-timestamp") ?? "",
      signature: req.get("svix-signature") ?? "",
      body: Buffer.isBuffer(req.body) ? req.body.toString() : "",
    });
    res.status(204).end();
  });
  return router;
}
