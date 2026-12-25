import { randomUUID } from "node:crypto";
import type { Redis } from "@outreachiq/shared/redis";
import jwt from "jsonwebtoken";
import { AppError, serviceUnavailable } from "../utils/errors";

const ISSUER = "outreachiq";
/** Tokens issued before the time stored here are refused. */
const signedOutKey = (userId: string) => `auth:signed-out:${userId}`;
const revokedKey = (tokenId: string) => `auth:revoked:${tokenId}`;

/** Who is making the request, taken from a verified token. */
export interface AuthContext {
  userId: string;
  tokenId: string;
  expiresAt: number;
}

interface TokenServiceOptions {
  redis: Pick<Redis, "set" | "mget">;
  secret: string;
  ttlMinutes: number;
}

export type TokenService = ReturnType<typeof createTokenService>;

export function createTokenService({ redis, secret, ttlMinutes }: TokenServiceOptions) {
  const unauthorized = () => new AppError(401, "UNAUTHORIZED", "Sign in to continue");

  const readClaims = (token: string): AuthContext & { issuedAt: number } => {
    let claims: string | jwt.JwtPayload;
    try {
      // Fixing the algorithm stops a token from choosing a weaker one.
      claims = jwt.verify(token, secret, { algorithms: ["HS256"], issuer: ISSUER });
    } catch {
      throw unauthorized();
    }
    if (typeof claims === "string" || !claims.sub || !claims.jti || !claims.exp || !claims.iat) throw unauthorized();
    return { userId: claims.sub, tokenId: claims.jti, expiresAt: claims.exp, issuedAt: claims.iat };
  };

  return {
    issue: (userId: string): string =>
      // With fractions of a second, so signOutEverywhere can tell old from new.
      jwt.sign({ iat: Date.now() / 1000 }, secret, {
        algorithm: "HS256",
        issuer: ISSUER,
        subject: userId,
        jwtid: randomUUID(),
        expiresIn: ttlMinutes * 60,
      }),

    async verify(token: string): Promise<AuthContext> {
      const { issuedAt, ...auth } = readClaims(token);
      // If Redis is down we cannot tell whether the token was revoked, so refuse.
      const [revoked, signedOutAt] = await redis
        .mget(revokedKey(auth.tokenId), signedOutKey(auth.userId))
        .catch((error: unknown) => {
          throw serviceUnavailable(error);
        });
      if (revoked || (signedOutAt && issuedAt <= Number(signedOutAt))) throw unauthorized();
      return auth;
    },

    /** Refuses every token this user has now. Later logins work. */
    async signOutEverywhere(userId: string): Promise<void> {
      await redis.set(signedOutKey(userId), Date.now() / 1000, "EX", ttlMinutes * 60).catch((error: unknown) => {
        throw serviceUnavailable(error);
      });
    },

    /** Remembers the token until it would have expired anyway. */
    async revoke({ tokenId, expiresAt }: AuthContext): Promise<void> {
      const secondsLeft = Math.max(1, Math.ceil(expiresAt - Date.now() / 1000));
      await redis.set(revokedKey(tokenId), "1", "EX", secondsLeft).catch((error: unknown) => {
        throw serviceUnavailable(error);
      });
    },
  };
}
