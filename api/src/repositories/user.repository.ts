import type { PrismaClient } from "@outreachiq/shared/prisma";
import { isDuplicate, isNotFound } from "../utils/prismaErrors";

/** Everything except the password hash, so it cannot leak by accident. */
const publicFields = { id: true, name: true, email: true, emailVerifiedAt: true, createdAt: true } as const;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: Date | null;
  createdAt: Date;
}

export type UserRepository = ReturnType<typeof createUserRepository>;

export const createUserRepository = (prisma: PrismaClient) => ({
  /** Returns null if the email is taken. The unique index decides, so this is race-safe. */
  async create(data: { name: string; email: string; passwordHash: string }): Promise<PublicUser | null> {
    try {
      return await prisma.user.create({ data, select: publicFields });
    } catch (error) {
      if (isDuplicate(error)) return null;
      throw error;
    }
  },

  findById: (id: string): Promise<PublicUser | null> =>
    prisma.user.findUnique({ where: { id }, select: publicFields }),

  findByEmail: (email: string): Promise<PublicUser | null> =>
    prisma.user.findUnique({ where: { email }, select: publicFields }),

  async setEmailVerified(id: string): Promise<PublicUser | null> {
    try {
      return await prisma.user.update({ where: { id }, data: { emailVerifiedAt: new Date() }, select: publicFields });
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },

  /** The reset link came by email, so using it also proves the address. False if the account no longer exists. */
  async updatePassword(id: string, passwordHash: string): Promise<boolean> {
    const { count } = await prisma.user.updateMany({ where: { id }, data: { passwordHash, emailVerifiedAt: new Date() } });
    return count === 1;
  },

  async updateName(id: string, name: string): Promise<PublicUser | null> {
    try {
      return await prisma.user.update({ where: { id }, data: { name }, select: publicFields });
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  },

  /** Only for checking a password. */
  findByEmailWithHash: (email: string) =>
    prisma.user.findUnique({ where: { email }, select: { ...publicFields, passwordHash: true } }),
});
