import { expect, it, vi } from "vitest";
import { EmailRejectedError } from "../src/providers/emailProvider";
import { createSimulatedProvider } from "../src/providers/simulatedProvider";

const message = {
  subject: "s", text: "t", headers: {}, tags: { delivery_id: "d", user_id: "u" }, idempotencyKey: "k1", signal: new AbortController().signal,
};

it("lets the address decide the result and never uses the network", async () => {
  const fetch = vi.spyOn(globalThis, "fetch");
  const provider = createSimulatedProvider({ delayMs: 0 });
  const send = (to: string) => provider.send({ ...message, to });
  expect(await send("ann@example.com")).toEqual({ messageId: "simulated-k1" });
  await expect(send("ann+fail@example.com")).rejects.toThrow(EmailRejectedError);
  await expect(send("ann+down@example.com")).rejects.not.toThrow(EmailRejectedError);
  expect(fetch).not.toHaveBeenCalled();
});

it("stops when the signal aborts", async () => {
  const provider = createSimulatedProvider({ delayMs: 60_000 });
  await expect(provider.send({ ...message, to: "a@example.com", signal: AbortSignal.timeout(10) })).rejects.toThrow();
});
