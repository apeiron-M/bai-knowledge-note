/**
 * A note's text on its way to the Switchboard. The page shows it until the
 * answer is here, and goes on showing it when the save failed: what somebody
 * typed must not vanish because the note still has the older text.
 */
export type ContentDraft = {
  noteId: string;
  text: string;
  /** The note's text when this was typed. */
  before: string;
  state: "saving" | "saved" | "failed";
};

/** The draft to show for a note, or null when the note itself says it all. */
export function draftToShow(
  draft: ContentDraft | null,
  noteId: string,
  content: string,
): ContentDraft | null {
  if (!draft || draft.noteId !== noteId || draft.text === content) return null;
  // Saved, and the note has moved on since: the note is newer.
  if (draft.state === "saved" && draft.before !== content) return null;
  return draft;
}
