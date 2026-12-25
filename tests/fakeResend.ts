import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeRequest {
  key: string;
  body: { from: string; to: string; reply_to?: string; subject: string; text: string; headers: Record<string, string>; tags: { name: string; value: string }[] };
}

/** A local stand-in for Resend's HTTP API. It remembers idempotency keys like the real one. */
export async function startFakeResend() {
  const requests: FakeRequest[] = [];
  const sent = new Map<string, string>();
  const failures: { status: number; body: string }[] = [];
  const server = createServer(async (req, res) => {
    let text = "";
    for await (const chunk of req) text += chunk;
    const key = String(req.headers["idempotency-key"]);
    requests.push({ key, body: JSON.parse(text) });
    const failure = failures.shift();
    if (!failure && !sent.has(key)) sent.set(key, `email-${sent.size + 1}`);
    res.writeHead(failure?.status ?? 200, { "content-type": "application/json" });
    res.end(failure?.body ?? JSON.stringify({ id: sent.get(key) }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requests,
    failNext: (status: number, name: string, message = "Reason") =>
      failures.push({ status, body: JSON.stringify({ statusCode: status, name, message }) }),
    async close() {
      server.closeAllConnections();
      server.close();
    },
  };
}
