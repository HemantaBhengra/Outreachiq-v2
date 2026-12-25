import type { createUnsubscribeTokens } from "@outreachiq/shared/unsubscribe";
import { type Request, type Response, Router } from "express";
import type { SuppressionRepository } from "../repositories/suppression.repository";

const page = (title: string, content: string) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>${title}</title>
<style>
body { font: 1.1rem/1.5 system-ui, sans-serif; max-width: 30rem; margin: 15vh auto; padding: 0 1rem }
button { font: inherit; padding: .6rem 1.2rem; cursor: pointer }
</style>
</head>
<body><h1>${title}</h1>${content}</body>
</html>`;

interface UnsubscribeOptions {
  tokens: Pick<ReturnType<typeof createUnsubscribeTokens>, "verify">;
  suppressions: SuppressionRepository;
}

/** Public: the signed token in the link is the permission. */
export function unsubscribeRoutes({ tokens, suppressions }: UnsubscribeOptions): Router {
  const send = (res: Response, status: number, title: string, content: string) =>
    res
      .status(status)
      .set("Cache-Control", "no-store")
      .set(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'"
      )
      .type("html")
      .send(page(title, content));
  const invalid = (res: Response) =>
    send(res, 400, "This link is not valid", "<p>Please open the complete link from the email.</p>");
  const readToken = ({ query }: Request) =>
    typeof query.token === "string" ? tokens.verify(query.token) : null;

  const router = Router();

  // Changes nothing: mail scanners open every link in an email.
  router.get("/", (req, res) => {
    if (!readToken(req)) return void invalid(res);
    // A form without an action posts to the current address, token included.
    send(
      res,
      200,
      "Unsubscribe?",
      '<p>You will get no more emails from this sender.</p><form method="post"><button>Unsubscribe</button></form>'
    );
  });

  // Used by the button above and by one-click unsubscribe in mail apps.
  router.post("/", async (req, res) => {
    const unsubscriber = readToken(req);
    if (!unsubscriber) return void invalid(res);
    await suppressions.add(unsubscriber.userId, unsubscriber.email, "UNSUBSCRIBED");
    send(res, 200, "You are unsubscribed", "<p>You will get no more emails from this sender.</p>");
  });
  return router;
}
