import { expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { prisma, signIn } = useTestApi();

it("changes only the name, and only of the signed-in user", async () => {
  const ann = await signIn("ann@example.com");
  const bob = await signIn("bob@example.com");
  const response = await ann.patch("/auth/me", { name: " Anna " });
  expect([response.status, response.body.name, response.body.email]).toEqual([200, "Anna", "ann@example.com"]);
  expect(response.body).not.toHaveProperty("passwordHash");
  expect((await bob.get("/auth/me")).body.name).toBe("Ann");
  for (const body of [{ name: "" }, {}, { name: "x", email: "new@example.com" }, { name: "x", id: bob.id }]) {
    expect((await ann.patch("/auth/me", body)).status).toBe(400);
  }
});

it("answers 401 when the account was deleted", async () => {
  const ann = await signIn();
  await prisma.user.deleteMany();
  expect((await ann.patch("/auth/me", { name: "x" })).status).toBe(401);
});
