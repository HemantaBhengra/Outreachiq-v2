/** Throws unless it is safe to run tests that write data and process email. */
export function assertSafeTestEnvironment(env: Record<string, string | undefined>): void {
  const url = env.DATABASE_URL ?? "";
  const database = URL.canParse(url) ? new URL(url).pathname.slice(1) : "";
  if (!database.endsWith("_test")) {
    throw new Error('Refusing to run tests: the database name must end with "_test"');
  }
  if (env.EMAIL_PROVIDER !== "simulated") {
    throw new Error("Refusing to run tests: EMAIL_PROVIDER must be simulated");
  }
}
