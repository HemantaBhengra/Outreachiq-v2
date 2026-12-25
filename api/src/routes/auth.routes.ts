import type { Redis } from "@outreachiq/shared/redis";
import { Router } from "express";
import { createAuthController } from "../controllers/auth.controller";
import { authenticate } from "../middleware/authenticate";
import { rateLimit } from "../middleware/rateLimit";
import type { AuthService } from "../services/auth.service";
import type { TokenService } from "../services/token.service";

interface AuthRouteOptions {
  auth: AuthService;
  tokens: TokenService;
  redis: Redis;
}

export function authRoutes({ auth, tokens, redis }: AuthRouteOptions): Router {
  const controller = createAuthController(auth);
  const limit = (name: string) => rateLimit({ redis, name, max: 10, windowSeconds: 15 * 60 });

  const router = Router();
  router.post("/register", limit("register"), controller.register);
  router.post("/login", limit("login"), controller.login);
  router.post("/forgot-password", limit("forgot-password"), controller.forgotPassword);
  router.post("/reset-password", limit("reset-password"), controller.resetPassword);
  router.post("/logout", authenticate(tokens), controller.logout);
  router.get("/me", authenticate(tokens), controller.me);
  router.patch("/me", authenticate(tokens), controller.updateMe);
  // Each email allows only a few guesses, so limiting the emails limits the guesses.
  const sendLimit = rateLimit({ redis, name: "verification", max: 3, windowSeconds: 60 * 60, perUser: true });
  router.post("/verification", authenticate(tokens), sendLimit, controller.sendVerification);
  router.post("/verification/confirm", authenticate(tokens), controller.verifyEmail);
  return router;
}
