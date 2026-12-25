import { describe, expect, it } from "vitest";
import { personalize, placeholderError } from "../src/personalize";

const person = { name: "Clara Ann Hughes", email: "clara@example.com" };

describe("personalize", () => {
  it("fills in every placeholder, however it is spaced or capitalised", () => {
    expect(personalize("Hi {{first_name}}, {{ Name }} <{{EMAIL}}>", person)).toBe(
      "Hi Clara, Clara Ann Hughes <clara@example.com>"
    );
  });

  it("leaves other text alone and does not read placeholders inside a name", () => {
    expect(personalize("{name} {{constructor}} $& ok", person)).toBe("{name} {{constructor}} $& ok");
    expect(personalize("{{name}}", { ...person, name: "$& {{email}}" })).toBe("$& {{email}}");
  });

  it("finds a mistyped placeholder", () => {
    expect(placeholderError("Hi {{first_name}} {{name}}")).toBeNull();
    expect(placeholderError("Hi {{frist_name}}")).toContain("{{frist_name}}");
    expect(placeholderError("Hi {{}}")).toContain("{{}}");
    expect(placeholderError("Hi {{toString}}")).not.toBeNull();
  });
});
