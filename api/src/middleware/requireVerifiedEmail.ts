import type { RequestHandler } from "express";
import type { UserRepository } from "../repositories/user.repository";
import { AppError } from "../utils/errors";
import { getAuth } from "./authenticate";

/**
 * For routes that send email. Replies go to the user's address, so it must
 * really be theirs. Used after authenticate().
 */
export const requireVerifiedEmail =
  (users: UserRepository): RequestHandler =>
  async (req, _res, next) => {
    const user = await users.findById(getAuth(req).userId);
    if (!user) throw new AppError(401, "UNAUTHORIZED", "Sign in to continue");
    if (!user.emailVerifiedAt) {
      throw new AppError(403, "EMAIL_NOT_VERIFIED", "Confirm your email address before you send emails");
    }
    next();
  };
