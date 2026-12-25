import request from "supertest";
import { expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { app, lines, signIn } = useTestApi();

it("answers unreadable requests with 4xx, not 500", async () => {
  const ann = await signIn();
  expect((await ann.get("/recipients/%E0%A4%A")).status).toBe(400);

  const send = (headers: Record<string, string>) =>
    request(app).post("/api/auth/login").set({ "content-type": "application/json", ...headers }).send("{}");
  for (const [headers, status] of [
    [{ "content-type": "application/json; charset=nope" }, 415],
    [{ "content-encoding": "nope" }, 415],
    [{ "content-encoding": "gzip" }, 400],
  ] as const) {
    const response = await send(headers);
    expect([response.status, response.body.error.code]).toEqual([status, "BAD_REQUEST"]);
  }
  expect(lines.join("\n")).not.toContain("unhandled_error");
});
