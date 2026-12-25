import { expect, it } from "vitest";
import { useTestApi } from "../api/tests/testApi";
import { startProcess } from "./processes";

const { queue, signIn } = useTestApi();

it("sends a campaign from the API through Redis and a separate worker process", async () => {
  const ann = await signIn();
  const id = await ann.addCampaign();
  const names = [...Array.from({ length: 10 }, (_, i) => `r${i}`), "bad+fail"];
  const recipientIds = await Promise.all(names.map(ann.addRecipient));
  await ann.post(`/campaigns/${id}/recipients`, { recipientIds });

  // The launch succeeds while no worker is running; the jobs wait in Redis.
  expect((await ann.post(`/campaigns/${id}/launch`)).status).toBe(202);
  await expect.poll(() => queue.getWaitingCount()).toBe(11);

  const worker = startProcess("workers/src/index.ts", { SIMULATED_DELAY_MS: "20" });
  try {
    await worker.waitFor("worker_started");
    const read = async () => (await ann.get(`/campaigns/${id}`)).body;
    await expect.poll(async () => (await read()).status, { timeout: 10_000 }).toBe("COMPLETED");
    expect((await read()).deliveries).toMatchObject({ total: 11, accepted: 10, failed: 1, delivered: 0 });
    // Finished jobs are removed from Redis.
    await expect.poll(async () => Object.values(await queue.getJobCounts())).toEqual([0, 0, 0, 0, 0, 0]);
  } finally {
    await worker.kill();
  }
});
