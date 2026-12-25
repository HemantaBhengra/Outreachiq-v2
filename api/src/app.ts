import { dispatchPending } from "@outreachiq/shared/dispatch";
import { errorFields, type Logger } from "@outreachiq/shared/logger";
import { createEmailCodes } from "@outreachiq/shared/emailVerification";
import { createPasswordResets } from "@outreachiq/shared/passwordReset";
import type { PrismaClient } from "@outreachiq/shared/prisma";
import { type EmailQueue, urgentJobOptions } from "@outreachiq/shared/queue";
import type { Redis } from "@outreachiq/shared/redis";
import { createUnsubscribeTokens } from "@outreachiq/shared/unsubscribe";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import type { ApiConfig } from "./config/env";
import { authenticate } from "./middleware/authenticate";
import { errorHandler, notFound } from "./middleware/errorHandler";
import { requireVerifiedEmail } from "./middleware/requireVerifiedEmail";
import { requestLogger } from "./middleware/requestLogger";
import { createCampaignRepository } from "./repositories/campaign.repository";
import { createDeadLetterRepository } from "./repositories/deadLetter.repository";
import { createDeliveryEventRepository } from "./repositories/deliveryEvent.repository";
import { createGroupRepository } from "./repositories/group.repository";
import { createRecipientRepository } from "./repositories/recipient.repository";
import { createSuppressionRepository } from "./repositories/suppression.repository";
import { createUserRepository } from "./repositories/user.repository";
import { analyticsRoutes } from "./routes/analytics.routes";
import { authRoutes } from "./routes/auth.routes";
import { campaignRoutes } from "./routes/campaign.routes";
import { deadLetterRoutes } from "./routes/deadLetter.routes";
import { groupRoutes } from "./routes/group.routes";
import { healthRoutes } from "./routes/health.routes";
import { recipientRoutes } from "./routes/recipient.routes";
import { unsubscribeRoutes } from "./routes/unsubscribe.routes";
import { webhookRoutes } from "./routes/webhook.routes";
import { createAuthService } from "./services/auth.service";
import { createCampaignService } from "./services/campaign.service";
import { createDeadLetterService } from "./services/deadLetter.service";
import { createGroupService } from "./services/group.service";
import { createRecipientService } from "./services/recipient.service";
import { createTokenService } from "./services/token.service";
import { createWebhookService } from "./services/webhook.service";
import { createDailyLimit } from "./utils/dailyLimit";

export interface AppOptions {
  config: Omit<ApiConfig, "DATABASE_URL" | "REDIS_URL">;
  logger: Logger;
  prisma: PrismaClient;
  redis: Redis;
  queue: Pick<EmailQueue, "add" | "addBulk">;
}

/** Builds the app without opening a port, so tests can use it directly. */
export function createApp({ config, logger, prisma, redis, queue }: AppOptions): Express {
  const app = express();
  app.set("trust proxy", config.TRUST_PROXY_HOPS);

  app.use(requestLogger(logger));
  app.use(helmet());
  app.use(
    cors({
      origin: config.CORS_ORIGINS,
      exposedHeaders: ["X-Request-Id", "Retry-After"],
      maxAge: 600,
    })
  );
  const suppressions = createSuppressionRepository(prisma);
  if (config.RESEND_WEBHOOK_SECRET) {
    const webhooks = createWebhookService({
      secret: config.RESEND_WEBHOOK_SECRET,
      events: createDeliveryEventRepository(prisma),
      suppressions,
      logger,
    });
    app.use("/api/webhooks", webhookRoutes(webhooks));
  }
  app.use(express.json({ limit: "1mb" }));

  const tokens = createTokenService({ redis, secret: config.JWT_SECRET, ttlMinutes: config.JWT_TTL_MINUTES });
  const users = createUserRepository(prisma);
  const recipients = createRecipientRepository(prisma);
  const campaigns = createCampaignRepository(prisma);

  app.use(healthRoutes({ prisma, redis }, logger));
  const unsubscribeTokens = createUnsubscribeTokens(config.UNSUBSCRIBE_SECRET);
  app.use("/api/unsubscribe", unsubscribeRoutes({ tokens: unsubscribeTokens, suppressions }));
  const auth = createAuthService({
    users,
    tokens,
    resets: createPasswordResets(redis),
    codes: createEmailCodes(redis),
    queueReset: (passwordResetUserId) => queue.add({ passwordResetUserId }, urgentJobOptions()),
    queueVerification: (verifyEmailUserId) => queue.add({ verifyEmailUserId }, urgentJobOptions()),
    logger,
  });
  app.use("/api/auth", authRoutes({ auth, tokens, redis }));
  app.use("/api/recipients", authenticate(tokens), recipientRoutes(createRecipientService(recipients)));
  app.use("/api/groups", authenticate(tokens), groupRoutes(createGroupService(createGroupRepository(prisma))));
  const verified = requireVerifiedEmail(users);
  // The deliveries are already saved, so a response does not wait for Redis. If
  // this fails, the worker's sweep queues them later.
  const dispatch = (campaignId: string) => {
    dispatchPending({ prisma, queue, logger }, { campaignId }).catch((error: unknown) => {
      logger.error("dispatch_failed", { campaignId, ...errorFields(error) });
    });
  };
  const dailyLimit = createDailyLimit(prisma, config.DAILY_EMAIL_LIMIT);
  const campaignService = createCampaignService({
    campaigns,
    recipients,
    users,
    suppressions,
    dailyLimit,
    logger,
    dispatch,
    queueTest: (testCampaignId, userId) => queue.add({ testCampaignId, userId }, urgentJobOptions()),
  });
  app.use("/api/campaigns", authenticate(tokens), campaignRoutes(campaignService, { redis, verified }));
  const deadLetterService = createDeadLetterService(createDeadLetterRepository(prisma), dailyLimit, dispatch);
  app.use("/api/dead-letters", authenticate(tokens), deadLetterRoutes(deadLetterService, verified));

  app.use("/api/analytics", authenticate(tokens), analyticsRoutes(prisma, config.DAILY_EMAIL_LIMIT));

  app.use(notFound);
  app.use(errorHandler(logger));
  return app;
}
