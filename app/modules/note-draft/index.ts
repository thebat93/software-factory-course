import { MAX_NOTE_LENGTH } from "~/lib/notes";
import { describe, type NoteDraft } from "./lib/draft";

export type { NoteDraft };

/**
 * What the Lesson page's note editor shows for the text in the box: the
 * character counter, whether there are unsaved changes, and whether Save is
 * allowed. Save stays off for an empty or over-long draft because the action
 * would reject it, and for an unchanged one because there is nothing to save.
 */
export function describeNoteDraft(
  draft: string,
  savedBody: string | null | undefined
): NoteDraft {
  return describe(draft, savedBody ?? "", MAX_NOTE_LENGTH);
}
