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
export function describe(
  draft: string,
  savedBody: string,
  maxLength: number
): NoteDraft {
  const text = draft.trim();
  const tooLong = text.length > maxLength;
  const unsaved = text !== savedBody;

  return {
    counter: `${text.length} / ${maxLength}`,
    tooLong,
    unsaved,
    canSave: unsaved && text.length > 0 && !tooLong,
  };
}
