import { describe, expect, it } from "vitest";
import { draftToShow, type ContentDraft } from "./content-draft.js";

const draft = (state: ContentDraft["state"]): ContentDraft => ({
  noteId: "note-1",
  text: "typed",
  before: "old",
  state,
});

describe("draftToShow", () => {
  it("shows what was typed until the note has it", () => {
    for (const state of ["saving", "saved", "failed"] as const) {
      expect(draftToShow(draft(state), "note-1", "old")?.text).toBe("typed");
      expect(draftToShow(draft(state), "note-1", "typed")).toBeNull();
    }
  });

  it("never shows one note's text in another", () => {
    expect(draftToShow(draft("failed"), "note-2", "old")).toBeNull();
  });

  it("gives way to a newer text only once it was saved", () => {
    expect(draftToShow(draft("saved"), "note-1", "from elsewhere")).toBeNull();
    expect(draftToShow(draft("saving"), "note-1", "from elsewhere")?.text).toBe(
      "typed",
    );
    expect(draftToShow(draft("failed"), "note-1", "from elsewhere")?.text).toBe(
      "typed",
    );
  });
});
