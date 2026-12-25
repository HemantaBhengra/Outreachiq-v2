import { createUnsubscribeTokens } from "@outreachiq/shared/unsubscribe";
import request from "supertest";
import { expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { app, lines, prisma, signIn } = useTestApi();
const tokens = createUnsubscribeTokens(process.env.UNSUBSCRIBE_SECRET!);
const link = (userId: string, email = "bo@example.com") =>
  `/api/unsubscribe?token=${tokens.create({ userId, email })}`;
const suppressions = () => prisma.suppression.findMany({ select: { userId: true, email: true, reason: true } });

it("shows a page that changes nothing, then unsubscribes with its button", async () => {
  const ann = await signIn();
  const page = await request(app).get(link(ann.id));
  expect([page.status, page.type]).toEqual([200, "text/html"]);
  expect(page.text).toContain('<form method="post">');
  expect(await suppressions()).toEqual([]);

  // A browser sends "Origin: null" here, because the page has no referrer.
  for (const origin of ["null", "http://localhost:3000"]) {
    const done = await request(app).post(link(ann.id)).set("Origin", origin).type("form").send("");
    expect(done.status).toBe(200);
    expect(done.text).toContain("You are unsubscribed");
  }
  expect(await suppressions()).toEqual([{ userId: ann.id, email: "bo@example.com", reason: "UNSUBSCRIBED" }]);
});

it("supports one-click unsubscribe from a mail app", async () => {
  const ann = await signIn();
  const response = await request(app).post(link(ann.id)).type("form").send("List-Unsubscribe=One-Click");
  expect(response.status).toBe(200);
  expect(await suppressions()).toHaveLength(1);
});

it("works after the recipient was deleted, and blocks only this sender", async () => {
  const ann = await signIn("ann@example.com");
  const bob = await signIn("bob@example.com");
  await ann.delete(`/recipients/${await ann.addRecipient("bo")}`);
  const theirs = await bob.addRecipient("bo");
  await request(app).post(link(ann.id));

  const again = await ann.addRecipient("bo");
  expect((await ann.get(`/recipients/${again}`)).body.status).toBe("SUPPRESSED");
  expect((await bob.get(`/recipients/${theirs}`)).body.status).toBe("SUBSCRIBED");
});

it("answers normally when the sender's account is gone", async () => {
  expect((await request(app).post(link("deleted"))).status).toBe(200);
});

it("refuses an invalid token and never logs one", async () => {
  const ann = await signIn();
  for (const path of ["/api/unsubscribe", "/api/unsubscribe?token=x.y", "/api/unsubscribe?token=a&token=b", `${link(ann.id)}x9`]) {
    expect((await request(app).get(path)).status).toBe(400);
    expect((await request(app).post(path)).status).toBe(400);
  }
  expect(await suppressions()).toEqual([]);
  await request(app).post(link(ann.id));
  expect(lines.join("\n")).not.toContain(link(ann.id).split("=")[1]);
});
