import { expect, it } from "vitest";
import { createUnsubscribeTokens } from "../src/unsubscribe";

const tokens = createUnsubscribeTokens("a".repeat(32));
const ann = { userId: "u1", email: "ann@example.com" };

it("reads back its own token, and always makes the same one", () => {
  expect(tokens.verify(tokens.create(ann))).toEqual(ann);
  expect(tokens.create(ann)).toBe(tokens.create(ann));
});

it("refuses changed, foreign and malformed tokens", () => {
  const [payload, signature] = tokens.create(ann).split(".");
  const other = tokens.create({ ...ann, email: "bob@example.com" }).split(".")[0];
  const foreign = createUnsubscribeTokens("b".repeat(32)).create(ann);
  for (const token of [`${other}.${signature}`, foreign, `${payload}.`, `${payload}`, "", ".", "a.b"]) {
    expect(tokens.verify(token)).toBeNull();
  }
});
