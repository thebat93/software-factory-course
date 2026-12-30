import { MAX_NOTE_LENGTH, noteBodySchema } from "~/lib/notes";

export type NoteDraft = {
  /** Characters that would be saved, against the limit, e.g. "12 / 2000". */
  counter: string;
  tooLong: boolean;
  /** Saving the draft would change the Note. */
  unsaved: boolean;
  canSave: boolean;
};

// The save action trims the body before it checks the limit and stores it,
// so every judgement here is made on the trimmed text too.
export function describeDraft(draft: string, savedBody: string): NoteDraft {
  const text = draft.trim();
  const unsaved = text !== savedBody;

  return {
    counter: `${text.length} / ${MAX_NOTE_LENGTH}`,
    tooLong: text.length > MAX_NOTE_LENGTH,
    unsaved,
    canSave: unsaved && noteBodySchema.safeParse(draft).success,
  };
}
