import { describe, it, expect } from "vitest";
import { MAX_NOTE_LENGTH, noteBodySchema } from "./notes";

function errorFor(body: string) {
  const result = noteBodySchema.safeParse(body);
  return result.success ? null : result.error.issues[0].message;
}

describe("noteBodySchema", () => {
  it("trims the body it accepts", () => {
    expect(noteBodySchema.parse("  a thought \n")).toBe("a thought");
  });

  it("asks for something when the body is blank", () => {
    expect(errorFor("   ")).toBe("Write something before saving your note.");
  });

  it("names the limit when the body is too long", () => {
    expect(errorFor("a".repeat(MAX_NOTE_LENGTH + 1))).toBe(
      "Your note is over 2,000 characters, so it was not saved."
    );
  });
});
