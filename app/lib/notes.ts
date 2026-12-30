import { z } from "zod";

export const MAX_NOTE_LENGTH = 2000;

/** What the save action accepts as a Note body. The editor checks drafts against it too. */
export const noteBodySchema = z
  .string()
  .trim()
  .min(1, "Write something before saving your note.")
  .max(
    MAX_NOTE_LENGTH,
    `Your note is over ${MAX_NOTE_LENGTH.toLocaleString("en")} characters, so it was not saved.`
  );
