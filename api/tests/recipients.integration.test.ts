import { describe, expect, it } from "vitest";
import { useTestApi } from "./testApi";

const { prisma, signIn } = useTestApi();

describe("recipients", () => {
  it("creates, reads, updates and removes a recipient", async () => {
    const ann = await signIn();
    const created = await ann.post("/recipients", { name: " Bo ", email: "Bo@Example.com" });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      id: expect.any(String),
      name: "Bo",
      email: "bo@example.com",
      status: "SUBSCRIBED",
      groups: [],
      createdAt: expect.any(String),
      updatedAt: expect.any(String),
    });
    const path = `/recipients/${created.body.id}`;
    expect((await ann.get(path)).body).toEqual(created.body);
    expect((await ann.patch(path, { name: "Beau" })).body).toMatchObject({ name: "Beau", email: "bo@example.com" });
    expect((await ann.delete(path)).status).toBe(204);
    expect((await ann.get(path)).status).toBe(404);
    expect((await ann.delete(path)).status).toBe(404);
  });

  it("refuses a duplicate email per user, on create and update, but allows it for another user", async () => {
    const ann = await signIn("ann@example.com");
    const bob = await signIn("bob@example.com");
    const input = { name: "Contact", email: "contact@example.com" };
    const results = await Promise.all([1, 2, 3].map(() => ann.post("/recipients", input)));
    expect(results.map((result) => result.status).sort()).toEqual([201, 409, 409]);
    expect((await bob.post("/recipients", input)).status).toBe(201);

    const other = await ann.addRecipient("other");
    const update = await ann.patch(`/recipients/${other}`, { email: "CONTACT@example.com" });
    expect([update.status, update.body.error.code]).toEqual([409, "RECIPIENT_EXISTS"]);
  });

  it("takes the status from the user's own suppression list", async () => {
    const ann = await signIn("ann@example.com");
    const bob = await signIn("bob@example.com");
    const ids = [await ann.addRecipient("contact"), await bob.addRecipient("contact")];
    await prisma.suppression.create({
      data: { userId: ann.id, email: "contact@example.com", reason: "UNSUBSCRIBED" },
    });
    expect((await ann.get(`/recipients/${ids[0]}`)).body.status).toBe("SUPPRESSED");
    expect((await bob.get(`/recipients/${ids[1]}`)).body.status).toBe("SUBSCRIBED");

    // Removing and adding the contact again does not undo the opt-out.
    await ann.delete(`/recipients/${ids[0]}`);
    const again = await ann.post("/recipients", { name: "Contact", email: "contact@example.com" });
    expect(again.body.status).toBe("SUPPRESSED");
  });

  it("pages through every recipient exactly once, even with equal timestamps", async () => {
    const ann = await signIn();
    const createdAt = new Date();
    await prisma.recipient.createMany({
      data: Array.from({ length: 5 }, (_, i) => ({
        userId: ann.id, name: `R${i}`, email: `r${i}@example.com`, createdAt,
      })),
    });
    const pages = [1, 2, 3, 4].map((page) => ann.get(`/recipients?page=${page}&pageSize=2`));
    const bodies = (await Promise.all(pages)).map((response) => response.body);
    expect(bodies.map((body) => body.data.length)).toEqual([2, 2, 1, 0]);
    expect(bodies[0].pagination).toEqual({ page: 1, pageSize: 2, total: 5 });
    const ids = bodies.flatMap((body) => body.data.map((row: { id: string }) => row.id));
    expect(new Set(ids).size).toBe(5);
  });

  it("searches names and emails and treats % and _ as plain text", async () => {
    const ann = await signIn();
    for (const name of ["a_b", "axb", "zoe"]) await ann.addRecipient(name);
    const search = async (text: string) =>
      (await ann.get(`/recipients?search=${encodeURIComponent(text)}`)).body.data
        .map((row: { name: string }) => row.name)
        .sort();
    expect(await search("ZOE")).toEqual(["zoe"]);
    expect(await search("a_b")).toEqual(["a_b"]);
    expect(await search("%")).toEqual([]);
    expect(await search("@example")).toEqual(["a_b", "axb", "zoe"]);
    expect(await search("")).toHaveLength(3);
  });

  it.each([
    ["an invalid email", { name: "Bo", email: "bo" }],
    ["an empty name", { name: "  ", email: "bo@example.com" }],
    ["a status set by the client", { name: "Bo", email: "bo@example.com", status: "SUBSCRIBED" }],
    ["a user ID set by the client", { name: "Bo", email: "bo@example.com", userId: "x" }],
  ])("rejects %s", async (_name, body) => {
    const ann = await signIn();
    expect((await ann.post("/recipients", body)).status).toBe(400);
  });

  it("imports many at once, skipping duplicates without changing them", async () => {
    const ann = await signIn("ann@example.com");
    const bob = await signIn("bob@example.com");
    await bob.addRecipient("new");
    await ann.addRecipient("old");
    const result = await ann.post("/recipients/import", {
      recipients: [
        { name: "Changed", email: "OLD@example.com" },
        { name: "New", email: "New@example.com" },
        { name: "Again", email: "new@example.com" },
      ],
    });
    expect([result.status, result.body]).toEqual([200, { added: 1, skipped: 2 }]);
    const { data } = (await ann.get("/recipients")).body;
    expect(data.map((row: { name: string; email: string }) => [row.name, row.email]).sort()).toEqual([
      ["New", "new@example.com"], ["old", "old@example.com"],
    ]);
  });

  it("imports nothing when a row is invalid or there are too many", async () => {
    const ann = await signIn();
    const row = (i: number) => ({ name: "R", email: `r${i}@example.com` });
    for (const recipients of [[], [row(1), { name: "R", email: "bad" }], Array.from({ length: 1_001 }, (_, i) => row(i))]) {
      expect((await ann.post("/recipients/import", { recipients })).status).toBe(400);
    }
    expect(await prisma.recipient.count()).toBe(0);
  });

  it("rejects an empty update and bad paging, and treats an impossible ID as missing", async () => {
    const ann = await signIn();
    const id = await ann.addRecipient("bo");
    expect((await ann.patch(`/recipients/${id}`, {})).status).toBe(400);
    for (const query of ["page=0", "pageSize=101", "page=x", "search=%00"]) {
      expect((await ann.get(`/recipients?${query}`)).status).toBe(400);
    }
    expect((await ann.get("/recipients/%00")).status).toBe(404);
  });
});
