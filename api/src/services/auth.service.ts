import { errorFields, type Logger } from "@outreachiq/shared/logger";
import type { createEmailCodes } from "@outreachiq/shared/emailVerification";
import type { createPasswordResets } from "@outreachiq/shared/passwordReset";
import type { PublicUser, UserRepository } from "../repositories/user.repository";
import { AppError, serviceUnavailable } from "../utils/errors";
import { hashPassword, verifyPassword } from "../utils/password";
import type { LoginInput, ProfileInput, RegisterInput, ResetPasswordInput } from "../validators/auth.validator";
import type { AuthContext, TokenService } from "./token.service";

export interface Session {
  user: PublicUser;
  token: string;
}

interface AuthServiceOptions {
  users: UserRepository;
  tokens: TokenService;
  resets: ReturnType<typeof createPasswordResets>;
  codes: ReturnType<typeof createEmailCodes>;
  queueReset: (userId: string) => Promise<unknown>;
  queueVerification: (userId: string) => Promise<unknown>;
  logger: Logger;
}

export type AuthService = ReturnType<typeof createAuthService>;

export const createAuthService = ({
  users,
  tokens,
  resets,
  codes,
  queueReset,
  queueVerification,
  logger,
}: AuthServiceOptions) => ({
  async register({ name, email, password }: RegisterInput): Promise<Session> {
    const user = await users.create({ name, email, passwordHash: await hashPassword(password) });
    if (!user) throw new AppError(409, "EMAIL_TAKEN", "An account with this email already exists");
    // The account works without the code, and the user can ask for another one.
    queueVerification(user.id).catch((error: unknown) =>
      logger.error("verification_failed", { userId: user.id, ...errorFields(error) })
    );
    return { user, token: tokens.issue(user.id) };
  },

  async login({ email, password }: LoginInput): Promise<Session> {
    const found = await users.findByEmailWithHash(email);
    const valid = await verifyPassword(password, found?.passwordHash);
    if (!found || !valid) {
      throw new AppError(401, "INVALID_CREDENTIALS", "The email or password is incorrect");
    }
    const { passwordHash: _hash, ...user } = found;
    return { user, token: tokens.issue(user.id) };
  },

  /** Never says whether the account exists. Problems are only logged, for the same reason. */
  async requestPasswordReset(email: string): Promise<void> {
    const user = await users.findByEmail(email);
    if (!user) return;
    // Not awaited: a slower answer would reveal that the account exists.
    resets
      .allowRequest(user.id)
      .then((allowed) => (allowed ? queueReset(user.id) : logger.warn("password_reset_limited", { userId: user.id })))
      .catch((error: unknown) => logger.error("password_reset_failed", { userId: user.id, ...errorFields(error) }));
  },

  async resetPassword({ token, password }: ResetPasswordInput): Promise<void> {
    const userId = await resets.redeem(token).catch((error: unknown) => {
      throw serviceUnavailable(error);
    });
    if (!userId || !(await users.updatePassword(userId, await hashPassword(password)))) {
      throw new AppError(400, "INVALID_RESET_LINK", "This link has expired or was already used. Ask for a new one.");
    }
    await tokens.signOutEverywhere(userId);
  },

  async sendVerification(userId: string): Promise<void> {
    await queueVerification(userId).catch((error: unknown) => {
      throw serviceUnavailable(error);
    });
  },

  async verifyEmail(userId: string, code: string): Promise<PublicUser> {
    const valid = await codes.redeem(userId, code).catch((error: unknown) => {
      throw serviceUnavailable(error);
    });
    if (!valid) {
      throw new AppError(400, "INVALID_CODE", "This code is wrong or has expired. Use the newest email, or ask for a new code.");
    }
    const user = await users.setEmailVerified(userId);
    if (!user) throw new AppError(401, "UNAUTHORIZED", "Sign in to continue");
    return user;
  },

  logout: (auth: AuthContext) => tokens.revoke(auth),

  async getUser(userId: string): Promise<PublicUser> {
    const user = await users.findById(userId);
    // The token is valid but its account no longer exists.
    if (!user) throw new AppError(401, "UNAUTHORIZED", "Sign in to continue");
    return user;
  },

  async updateUser(userId: string, { name }: ProfileInput): Promise<PublicUser> {
    const user = await users.updateName(userId, name);
    if (!user) throw new AppError(401, "UNAUTHORIZED", "Sign in to continue");
    return user;
  },
});
