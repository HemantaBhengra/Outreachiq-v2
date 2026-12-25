import bcrypt from "bcrypt";

/** bcrypt ignores everything after 72 bytes, so longer passwords are refused. */
export const MAX_PASSWORD_BYTES = 72;

/** Each +1 doubles the time to compute, and to guess, a password. */
const COST = 12;

export const hashPassword = (password: string) => bcrypt.hash(password, COST);

let unusableHash: Promise<string> | undefined;

/**
 * Pass undefined when the account does not exist. A comparison still runs, so
 * response time does not reveal which emails are registered.
 */
export async function verifyPassword(password: string, hash: string | undefined): Promise<boolean> {
  unusableHash ??= hashPassword(crypto.randomUUID());
  const matches = await bcrypt.compare(password, hash ?? (await unusableHash));
  return matches && hash !== undefined && Buffer.byteLength(password) <= MAX_PASSWORD_BYTES;
}
