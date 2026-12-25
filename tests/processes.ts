import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

/** Starts a real API or worker process and collects its JSON log lines. */
export function startProcess(entry: string, env: Record<string, string> = {}) {
  const child = spawn(process.execPath, ["--import", "tsx", entry], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  const closed = once(child, "close").then(([code]) => code as number | null);

  return {
    output: () => output,
    closed,
    async waitFor(event: string, timeoutMs = 15_000) {
      const deadline = Date.now() + timeoutMs;
      while (!output.includes(`"event":"${event}"`)) {
        if (Date.now() > deadline || child.exitCode !== null) {
          throw new Error(`"${event}" was not logged. Output:\n${output}`);
        }
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    },
    async kill() {
      child.kill("SIGKILL");
      await closed;
    },
  };
}
