import { errorFields, type Logger } from "./logger";

export interface ShutdownStep {
  name: string;
  run: () => Promise<unknown>;
}

interface ShutdownOptions {
  logger: Logger;
  /** Run in order: stop taking work first, close connections last. */
  steps: ShutdownStep[];
  timeoutMs?: number;
  exit?: (code: number) => void;
}

/**
 * Builds a shutdown function that runs each step once, continues when a step
 * fails, and forces an exit if the steps take too long.
 */
export function createShutdown({
  logger,
  steps,
  timeoutMs = 15_000,
  exit = (code) => process.exit(code),
}: ShutdownOptions) {
  let started = false;

  return async (reason: string, exitCode = 0): Promise<void> => {
    if (started) return;
    started = true;
    logger.info("shutdown_started", { reason });

    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      logger.error("shutdown_timed_out", { timeoutMs });
      exit(1);
    }, timeoutMs);

    let failed = false;
    for (const step of steps) {
      try {
        await step.run();
      } catch (error) {
        failed = true;
        logger.error("shutdown_step_failed", { step: step.name, ...errorFields(error) });
      }
    }

    clearTimeout(timer);
    if (timedOut) return;
    logger.info("shutdown_complete");
    exit(failed ? 1 : exitCode);
  };
}

/** Docker sends SIGTERM to stop a container; Ctrl+C sends SIGINT. */
export function onShutdownSignal(shutdown: (reason: string) => Promise<void>): void {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => void shutdown(signal));
  }
}
