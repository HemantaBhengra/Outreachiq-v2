/** Number of integration test files that may run at the same time. */
export const TEST_WORKERS = 4;

/** Each test worker gets its own database, such as "w1_outreachiq_test". */
export function workerDatabaseUrl(baseUrl: string, worker: number): string {
  const url = new URL(baseUrl);
  url.pathname = `/w${worker}_${url.pathname.slice(1)}`;
  return url.href;
}
