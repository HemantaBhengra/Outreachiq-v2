import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createEmailCodes } from "@outreachiq/shared/emailVerification";
import { createPasswordResets } from "@outreachiq/shared/passwordReset";
import { createUnsubscribeTokens } from "@outreachiq/shared/unsubscribe";
import { type Browser, chromium, type Page } from "playwright-core";
import { preview, type PreviewServer } from "vite";
import { afterAll, beforeAll, expect, it } from "vitest";
import { startProcess } from "./processes";
import { useTestServices } from "./testDatabase";

const API_URL = "http://localhost:3912";
const WEB_URL = "http://localhost:5191";
const { prisma, queue, redis } = useTestServices();

const cleanups: (() => unknown)[] = [];
let browser: Browser;

beforeAll(async () => {
  const outDir = mkdtempSync(join(tmpdir(), "outreachiq-e2e-"));
  cleanups.push(() => rmSync(outDir, { recursive: true, force: true }));
  execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "frontend", "--outDir", outDir], {
    env: { ...process.env, NODE_ENV: "production", VITE_API_URL: API_URL },
    stdio: "pipe",
  });
  const web: PreviewServer = await preview({
    root: "frontend",
    logLevel: "error",
    build: { outDir },
    preview: { port: 5191, strictPort: true },
  });
  cleanups.push(() => web.close());

  const api = startProcess("api/src/server.ts", { API_PORT: "3912", CORS_ORIGINS: WEB_URL });
  cleanups.push(() => api.kill());
  await api.waitFor("api_started");

  // Uses the installed browser. Set BROWSER_CHANNEL=chrome if you have no Edge.
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ?? "msedge" });
  cleanups.push(() => browser.close());
});
afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const confirm = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name }).click();
const cell = (page: Page, name: string) => page.getByRole("cell", { name, exact: true });
const menu = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();

async function draftCampaign(page: Page, name: string) {
  await menu(page, "Campaigns");
  await page.getByRole("link", { name: "New campaign" }).click();
  await page.getByLabel("Campaign name").fill(name);
  await page.getByLabel("Email subject").fill("Hello");
  await page.getByLabel("Email text").fill("Hi there");
  await button(page, "Save draft").click();
  await page.getByRole("heading", { name }).waitFor();
  await button(page, "Add recipients").click();
}

it("runs the complete workflow", async () => {
  const page = await browser.newPage();
  page.setDefaultTimeout(10_000);
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));

  // Register, sign out, log in.
  await page.goto(`${WEB_URL}/register`);
  await page.getByLabel("Name").fill("Ann");
  await page.getByLabel("Email").fill("ann@example.com");
  await page.getByLabel("Password").fill("correct horse battery");
  await button(page, "Create account").click();
  await button(page, "Sign out").click();
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
  await page.getByLabel("Email").fill("ann@example.com");
  await page.getByLabel("Password").fill("correct horse battery");
  await button(page, "Sign in").click();
  await page.getByRole("heading", { name: "Dashboard" }).waitFor();

  // Confirm the address. The code is made here, because emails are simulated.
  const { id: userId } = await prisma.user.findFirstOrThrow();
  const code = await createEmailCodes(redis).issue(userId);
  await page.getByLabel("Code").fill("12345678" === code ? "12345679" : "12345678");
  await button(page, "Confirm email").click();
  await page.getByText("This code is wrong or has expired").waitFor();
  await page.getByLabel("Code").fill(code);
  await button(page, "Confirm email").click();
  await page.getByText("Email confirmed.").waitFor();

  // Add recipients. "+down" always gets a temporary error.
  await menu(page, "Recipients");
  for (const email of ["bo@example.com", "cy+down@example.com"]) {
    await button(page, "Add recipient").click();
    await page.getByRole("dialog").getByLabel("Name").fill("Someone");
    await page.getByRole("dialog").getByLabel("Email").fill(email);
    await confirm(page, "Save");
    await cell(page, email).waitFor();
  }

  // Import a file. One row is already there and one is wrong.
  await button(page, "Import CSV").click();
  const buffer = Buffer.from("First name,Last name,Email\nDi,Fox,di@example.com\nBo,,bo@example.com\nEd,,wrong\n");
  await page.getByLabel("CSV file").setInputFiles({ name: "people.csv", mimeType: "text/csv", buffer });
  await page.getByText("Row 4: The email address is missing or not valid").waitFor();
  await page.getByLabel("Add everyone to a group").selectOption({ label: "New group…" });
  await page.getByLabel("Name of the new group").fill("Imported");
  await confirm(page, "Import 2 recipients");
  await page.getByText("1 recipient added. 1 already in your list, left unchanged.").waitFor();
  await confirm(page, "Done");
  await button(page, "Remove di@example.com").click();
  await confirm(page, "Remove");
  await cell(page, "di@example.com").waitFor({ state: "detached" });

  // Groups: rename one, take someone out of it, and put someone in.
  await button(page, "Groups").click();
  await button(page, "Rename Imported").click();
  await page.getByLabel("Group name").fill("Customers");
  await button(page, "Rename").click();
  await page.getByRole("dialog").getByText("Customers").waitFor();
  await button(page, "Close").click();
  await page.getByLabel("Group", { exact: true }).selectOption({ label: "Customers (1)" });
  await cell(page, "cy+down@example.com").waitFor({ state: "detached" });
  await page.getByLabel("Select bo@example.com").check();
  await button(page, "Take out of “Customers”").click();
  await page.getByText("Nobody is in this group").waitFor();
  await page.getByLabel("Group", { exact: true }).selectOption({ label: "Everyone" });
  await page.getByLabel("Select everyone on this page").check();
  await button(page, "Add to a group").click();
  await page.getByRole("dialog").getByLabel("Group", { exact: true }).selectOption({ label: "Customers" });
  await confirm(page, "Add to group");
  await cell(page, "Customers").first().waitFor();

  // A placeholder goes in at the cursor, and the preview fills it in.
  await draftCampaign(page, "Personal campaign");
  await page.getByRole("checkbox", { name: /bo@example.com/ }).check();
  await confirm(page, "Add 1 recipient");
  await page.getByRole("link", { name: "Edit", exact: true }).click();
  await page.getByLabel("Email text").fill("Dear ");
  await button(page, "Insert {{first_name}}").click();
  await button(page, "Save draft").click();
  await page.getByText("Dear Someone").waitFor();
  await button(page, "Send me a test").click();
  await page.getByText("Test on its way to ann@example.com").waitFor();

  // Schedule it, then change your mind.
  await button(page, "Schedule").click();
  await page.getByLabel("Send at").fill("2020-01-01T09:00");
  await confirm(page, "Schedule");
  await page.getByText("Choose a time in the future").waitFor();
  await page.getByLabel("Send at").fill(`${new Date().getFullYear() + 1}-01-01T09:00`);
  await confirm(page, "Schedule");
  await page.getByText("Goes out 1 Jan").or(page.getByText("Goes out Jan 1")).waitFor();
  await button(page, "Cancel schedule").click();
  await button(page, "Launch").waitFor();
  await queue.empty();

  // Launch to a whole group, then stop it. No worker is running, so nothing was sent.
  await draftCampaign(page, "Stopped campaign");
  await page.getByLabel("Add a whole group").selectOption({ label: "Customers (2)" });
  await button(page, "Add group").click();
  await page.getByText("2 recipients added.").waitFor();
  await button(page, "Launch").click();
  await page.getByText("Replies go to ann@example.com.").waitFor();
  await confirm(page, "Launch");
  await button(page, "Stop sending").click();
  await confirm(page, "Stop sending");
  await page.getByText("Stopped. 2 emails were not sent.").waitFor();
  await prisma.campaign.deleteMany({ where: { name: "Stopped campaign" } });
  await queue.empty();

  // Create and launch a campaign. No worker is running yet, so the jobs wait.
  await draftCampaign(page, "First campaign");
  await page.getByLabel("Select everyone on this page").check();
  await confirm(page, "Add 2 recipients");
  await button(page, "Launch").click();
  await confirm(page, "Launch");
  await page.getByText("Launched with 2 emails.").waitFor();
  await expect.poll(() => queue.getWaitingCount()).toBe(2);

  // The worker sends one email. The other fails three times.
  const worker = startProcess("workers/src/index.ts", { SIMULATED_DELAY_MS: "50", RETRY_DELAY_SECONDS: "0.1" });
  cleanups.push(() => worker.kill());
  await page.getByText("Completed").waitFor({ timeout: 20_000 });
  const statuses = async () =>
    (await prisma.emailDelivery.findMany({ orderBy: { email: "asc" } })).map((row) => [row.status, row.attemptCount]);
  expect(await statuses()).toEqual([["ACCEPTED", 1], ["FAILED", 3]]);

  // It is in the dead-letter list. Retrying gives it three new attempts.
  await menu(page, "Failed emails");
  await cell(page, "cy+down@example.com").waitFor();
  await button(page, "Retry cy+down@example.com").click();
  await confirm(page, "Retry");
  const attempts = () => worker.output().split('"event":"provider_error"').length - 1;
  await expect.poll(attempts, { timeout: 15_000 }).toBe(6);
  await expect.poll(statuses).toEqual([["ACCEPTED", 1], ["FAILED", 3]]);

  // The recipient unsubscribes in their own browser, with the link from the email.
  const token = createUnsubscribeTokens(process.env.UNSUBSCRIBE_SECRET!).create({ userId, email: "bo@example.com" });
  const recipientPage = await browser.newPage();
  await recipientPage.goto(`${API_URL}/api/unsubscribe?token=${token}`);
  await button(recipientPage, "Unsubscribe").click();
  await recipientPage.getByRole("heading", { name: "You are unsubscribed" }).waitFor();

  // The address is blocked and cannot be chosen for a new campaign.
  await menu(page, "Recipients");
  await page.reload();
  await page.getByRole("row", { name: /bo@example.com/ }).getByText("Opted out").waitFor();
  await draftCampaign(page, "Second campaign");
  expect(await page.getByRole("checkbox", { name: /bo@example.com/ }).isDisabled()).toBe(true);
  await page.keyboard.press("Escape");

  // A forgotten password. The link is made here, because emails are simulated.
  await button(page, "Sign out").click();
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await page.getByLabel("Email").fill("ann@example.com");
  await button(page, "Send link").click();
  await page.getByText("If ann@example.com has an account").waitFor();
  await expect.poll(() => worker.output()).toContain("password_reset_email_finished");
  await page.goto(`${WEB_URL}/reset-password#token=${await createPasswordResets(redis).issue(userId)}`);
  await page.getByLabel("New password").fill("a brand new password");
  await button(page, "Change password").click();
  await page.getByRole("link", { name: "Go to sign in" }).click();
  await page.getByLabel("Email").fill("ann@example.com");
  await page.getByLabel("Password").fill("a brand new password");
  await button(page, "Sign in").click();
  await page.getByRole("heading", { name: "Dashboard" }).waitFor();

  expect(pageErrors).toEqual([]);
});
