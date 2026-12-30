import { describe, it, expect } from "vitest";
import { describeNoteDraft } from "../index";
import { MAX_NOTE_LENGTH } from "~/lib/notes";

describe("describeNoteDraft", () => {
  it("counts the characters against the limit", () => {
    expect(describeNoteDraft("hello", null).counter).toBe(
      `5 / ${MAX_NOTE_LENGTH}`
    );
  });

  it("allows saving a new, non-empty note", () => {
    expect(describeNoteDraft("first thought", null)).toEqual({
      counter: `13 / ${MAX_NOTE_LENGTH}`,
      tooLong: false,
      unsaved: true,
      canSave: true,
    });
  });

  it("does not allow saving an empty or blank draft", () => {
    expect(describeNoteDraft("", null).canSave).toBe(false);
    expect(describeNoteDraft("   \n", null).canSave).toBe(false);
  });

  it("treats a missing note like an empty one", () => {
    expect(describeNoteDraft("", undefined).unsaved).toBe(false);
    expect(describeNoteDraft("", null).unsaved).toBe(false);
  });

  it("does not allow saving a draft identical to the saved note", () => {
    const draft = describeNoteDraft("same", "same");
    expect(draft.unsaved).toBe(false);
    expect(draft.canSave).toBe(false);
  });

  it("does not allow clearing a saved note, which the action would reject", () => {
    const draft = describeNoteDraft("  ", "something I wrote");
    expect(draft.unsaved).toBe(true);
    expect(draft.canSave).toBe(false);
  });

  it("allows saving an edit to the saved note", () => {
    const draft = describeNoteDraft("same, edited", "same");
    expect(draft.unsaved).toBe(true);
    expect(draft.canSave).toBe(true);
  });

  it("accepts a draft exactly at the limit", () => {
    const draft = describeNoteDraft("a".repeat(MAX_NOTE_LENGTH), null);
    expect(draft.tooLong).toBe(false);
    expect(draft.canSave).toBe(true);
  });

  it("flags and refuses a draft one character over the limit", () => {
    const draft = describeNoteDraft("a".repeat(MAX_NOTE_LENGTH + 1), null);
    expect(draft.tooLong).toBe(true);
    expect(draft.canSave).toBe(false);
  });
});

describe("describeNoteDraft, on surrounding whitespace", () => {
  it("does not count leading and trailing whitespace, which is not saved", () => {
    expect(describeNoteDraft("  hi \n", null).counter).toBe(
      `2 / ${MAX_NOTE_LENGTH}`
    );
  });

  it("treats a draft that only adds surrounding whitespace as saved", () => {
    const draft = describeNoteDraft("same\n\n", "same");
    expect(draft.unsaved).toBe(false);
    expect(draft.canSave).toBe(false);
  });

  it("accepts a draft that is over the limit only by its surrounding whitespace", () => {
    const draft = describeNoteDraft(` ${"a".repeat(MAX_NOTE_LENGTH)} `, null);
    expect(draft.tooLong).toBe(false);
    expect(draft.canSave).toBe(true);
  });
});
