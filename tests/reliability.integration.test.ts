import { expect, it } from "vitest";
import { useTestApi } from "../api/tests/testApi";
import { startProcess } from "./processes";

const { prisma, redis, signIn } = useTestApi();

async function launch(names: string[]) {
  const ann = await signIn();
  const id = await ann.addCampaign();
  const recipientIds = await Promise.all(names.map(ann.addRecipient));
  await ann.post(`/campaigns/${id}/recipients`, { recipientIds });
  await ann.post(`/campaigns/${id}/launch`);
  return { ann, read: async () => (await ann.get(`/campaigns/${id}`)).body };
}
const startWorker = async (env: Record<string, string>) => {
  const worker = startProcess("workers/src/index.ts", env);
  await worker.waitFor("worker_started");
  return worker;
};

it("retries through Bull until the attempts are used, then retries from the dead-letter list", async () => {
  const { ann, read } = await launch(["bo", "cy+down"]);
  const worker = await startWorker({ SIMULATED_DELAY_MS: "0", RETRY_DELAY_SECONDS: "0.05" });
  try {
    await expect.poll(async () => (await read()).status, { timeout: 10_000 }).toBe("COMPLETED");
    expect((await read()).deliveries).toMatchObject({ accepted: 1, failed: 1 });
    const [letter] = (await ann.get("/dead-letters")).body.data;
    expect(letter).toMatchObject({ recipientEmail: "cy+down@example.com", attemptCount: 3 });

    expect((await ann.post(`/dead-letters/${letter.id}/retry`)).status).toBe(202);
    const attempts = () => worker.output().split('"event":"provider_error"').length - 1;
    await expect.poll(attempts, { timeout: 10_000 }).toBe(6);
    await expect.poll(async () => (await read()).status).toBe("COMPLETED");
  } finally {
    await worker.kill();
  }
});

it("finishes the campaign after a worker is killed mid-send and Redis loses its data", async () => {
  const { read } = await launch(["bo", "cy"]);
  const first = await startWorker({ SIMULATED_DELAY_MS: "9000" });
  await expect.poll(async () => (await read()).deliveries.processing, { timeout: 10_000 }).toBe(2);
  await first.kill();

  await redis.flushdb();
  // Pretend that two minutes have passed.
  await prisma.emailDelivery.updateMany({ data: { updatedAt: new Date(Date.now() - 121_000) } });
  const second = await startWorker({ SIMULATED_DELAY_MS: "0", SWEEP_INTERVAL_SECONDS: "0.3" });
  try {
    await expect.poll(async () => (await read()).status, { timeout: 10_000 }).toBe("COMPLETED");
    expect((await read()).deliveries).toMatchObject({ total: 2, accepted: 2 });
    expect((await prisma.emailDelivery.findMany()).map((delivery) => delivery.attemptCount)).toEqual([2, 2]);
  } finally {
    await second.kill();
  }
});

it("keeps two workers together below the rate limit", async () => {
  const { read } = await launch(Array.from({ length: 12 }, (_, i) => `r${i}`));
  const env = { SIMULATED_DELAY_MS: "0", EMAILS_PER_SECOND: "4" };
  const workers = await Promise.all([startWorker(env), startWorker(env)]);
  try {
    await expect.poll(async () => (await read()).status, { timeout: 15_000 }).toBe("COMPLETED");
    const times = (await prisma.emailDelivery.findMany()).map((delivery) => delivery.sentAt!.getTime());
    // Four at once, then at least two more windows of one second.
    expect(Math.max(...times) - Math.min(...times)).toBeGreaterThan(1_500);
    expect((await prisma.emailDelivery.findMany()).every((delivery) => delivery.attemptCount === 1)).toBe(true);
  } finally {
    await Promise.all(workers.map((worker) => worker.kill()));
  }
});
