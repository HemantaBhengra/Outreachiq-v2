import { createHmac, timingSafeEqual } from "node:crypto";

export interface Unsubscriber {
  userId: string;
  email: string;
}

/**
 * Signed tokens for unsubscribe links. The token itself says who opts out of
 * whose emails, so a link keeps working after the recipient or campaign was
 * deleted. It has no expiry and no timestamp: links must work in old emails,
 * and every attempt to send an email must have the same content.
 */
export function createUnsubscribeTokens(secret: string) {
  const sign = (payload: string) => createHmac("sha256", secret).update(payload).digest();

  return {
    create({ userId, email }: Unsubscriber): string {
      const payload = Buffer.from(JSON.stringify([userId, email])).toString("base64url");
      return `${payload}.${sign(payload).toString("base64url")}`;
    },

    /** Null when the token was not made with this secret. */
    verify(token: string): Unsubscriber | null {
      const [payload = "", signature = ""] = token.split(".");
      const expected = sign(payload);
      const actual = Buffer.from(signature, "base64url");
      // Takes the same time wherever the first wrong byte is.
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
      const [userId, email] = JSON.parse(Buffer.from(payload, "base64url").toString()) as [string, string];
      return { userId, email };
    },
  };
}
