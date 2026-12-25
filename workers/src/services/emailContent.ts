import type { createUnsubscribeTokens, Unsubscriber } from "@outreachiq/shared/unsubscribe";

/** Adds the unsubscribe link to the text, and the headers behind a mail app's own button. */
export function addUnsubscribe(
  body: string,
  recipient: Unsubscriber,
  tokens: Pick<ReturnType<typeof createUnsubscribeTokens>, "create">,
  publicApiUrl: string
) {
  const url = new URL("/api/unsubscribe", publicApiUrl);
  url.searchParams.set("token", tokens.create(recipient));
  return {
    text: `${body}\n\n--\nUnsubscribe: ${url.href}\n`,
    headers: {
      "List-Unsubscribe": `<${url.href}>`,
      // One-click unsubscribe, RFC 8058.
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
