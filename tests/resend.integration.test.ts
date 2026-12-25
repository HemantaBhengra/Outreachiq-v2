import request from "supertest";
import { expect, it } from "vitest";
import { useTestApi } from "../api/tests/testApi";
import { postEvent } from "../api/tests/webhookEvent";
import { startFakeResend } from "./fakeResend";
import { startProcess } from "./processes";

const { app, prisma, signIn } = useTestApi();

it("sends through the Resend SDK, applies the webhook, and stops after an unsubscribe", async () => {
  const fake = await startFakeResend();
  // RESEND_BASE_URL is read by the SDK, so nothing leaves this computer.
  const worker = startProcess("workers/src/index.ts", {
    EMAIL_PROVIDER: "resend", RESEND_API_KEY: "test", RESEND_BASE_URL: fake.url,
    EMAIL_FROM: "ann@example.com", RETRY_DELAY_SECONDS: "0.05",
  });
  try {
    await worker.waitFor("worker_started");
    const ann = await signIn();
    const recipientIds = [await ann.addRecipient("bo")];
    const [first, second] = [await ann.addCampaign(), await ann.addCampaign()];
    for (const id of [first, second]) await ann.post(`/campaigns/${id}/recipients`, { recipientIds });

    fake.failNext(500, "internal_server_error"); // The first attempt fails.
    await ann.post(`/campaigns/${first}/launch`);
    const stats = async (id: string) => (await ann.get(`/campaigns/${id}/analytics`)).body;
    await expect.poll(() => stats(first), { timeout: 10_000 }).toMatchObject({ accepted: 1, delivered: 0 });
    expect(fake.requests).toHaveLength(2);
    expect(fake.requests[1]).toEqual(fake.requests[0]); // Same key and same content.

    const { body, key } = fake.requests[0]!;
    expect(body.reply_to).toBe("ann@example.com");
    const target = { deliveryId: key, userId: ann.id, email: "bo@example.com", messageId: "email-1" };
    expect((await postEvent(app, "email.delivered", target)).status).toBe(204);
    expect(await stats(first)).toMatchObject({ accepted: 0, delivered: 1 });

    // Follow the link exactly as it appears in the email.
    const link = new URL(/https?:\S+/.exec(body.text)![0]);
    expect(body.headers["List-Unsubscribe"]).toBe(`<${link.href}>`);
    expect((await request(app).post(link.pathname + link.search)).status).toBe(200);
    expect((await ann.post(`/campaigns/${second}/launch`)).body.error.code).toBe("NO_ELIGIBLE_RECIPIENTS");
    expect(await prisma.emailDelivery.count()).toBe(1);
    expect(worker.output()).not.toContain("bo@example.com");
  } finally {
    await worker.kill();
    await fake.close();
  }
});
