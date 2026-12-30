import { describeDraft, type NoteDraft } from "./lib/draft";

export type { NoteDraft };

/**
 * What the Lesson page's note editor shows for the text in the box: the
 * character counter, whether there are unsaved changes, and whether Save is
 * allowed. Save stays off for a draft the save action would reject, and for
 * an unchanged one because there is nothing to save.
 */
export function describeNoteDraft(
  draft: string,
  savedBody: string | null | undefined
): NoteDraft {
  return describeDraft(draft, savedBody ?? "");
}
