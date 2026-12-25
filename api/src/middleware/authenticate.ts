import type { Request, RequestHandler } from "express";
import type { AuthContext, TokenService } from "../services/token.service";
import { AppError } from "../utils/errors";

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

/** Requires a valid "Authorization: Bearer <token>" header. */
export const authenticate =
  (tokens: TokenService): RequestHandler =>
  async (req, _res, next) => {
    const token = /^Bearer (\S+)$/i.exec(req.headers.authorization ?? "")?.[1];
    if (!token) throw new AppError(401, "UNAUTHORIZED", "Sign in to continue");
    req.auth = await tokens.verify(token);
    next();
  };

/** The signed-in user. This is the only source of a user ID in the API. */
export function getAuth(req: Request): AuthContext {
  if (!req.auth) throw new Error("getAuth() was used on a route without authenticate()");
  return req.auth;
}
