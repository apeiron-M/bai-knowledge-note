import { describe, expect, it } from "vitest";
import {
  hasToolCallMarkup,
  parseTextToolCalls,
  stripToolCallMarkup,
} from "./text-tool-calls.js";

/** Verbatim from LFM 1.7B on "What is the vault about?": the tool's name as a tag, mismatched closers. */
const SEEN = `<search_vault>
<parameter name="query">what is this vault about map of content hub overview</parameter>
<parameter name="limit">6</parameter>
</search>
</invoke>`;

describe("tool calls written as the tool's own tag", () => {
  it("parses the broken form small models write into a call that runs", () => {
    expect(hasToolCallMarkup(SEEN)).toBe(true);
    const r = parseTextToolCalls(SEEN, "t");
    expect(r.calls).toEqual([
      {
        id: "t-1",
        type: "function",
        function: {
          name: "search_vault",
          arguments: JSON.stringify({
            query: "what is this vault about map of content hub overview",
            limit: 6,
          }),
        },
      },
    ]);
    expect(r.text).toBe("");
  });

  it("keeps the prose around it and accepts Qwen-style parameters and a matching closer", () => {
    const r = parseTextToolCalls(
      "Let me look.\n<read_note><parameter=documentId>abc</parameter></read_note>\nThen answer.",
    );
    expect(r.calls.map((c) => [c.function.name, c.function.arguments])).toEqual(
      [["read_note", '{"documentId":"abc"}']],
    );
    expect(r.text).toBe("Let me look.\nThen answer.");
  });

  it("never takes a template tag for a tool's name", () => {
    const r = parseTextToolCalls(
      '<parameter><parameter name="q">x</parameter></parameter>',
    );
    expect(r.calls).toEqual([]);
  });
});

describe("stripping what cannot be run", () => {
  it("removes every trace of the broken form, closers included", () => {
    expect(
      stripToolCallMarkup(`The vault covers AI research.\n${SEEN}\nFound it.`),
    ).toBe("The vault covers AI research.\n\nFound it.");
  });

  it("removes a call cut off mid-stream, so a streaming bubble never shows it", () => {
    const partial =
      'Checking.\n<search_vault>\n<parameter name="query">what is this vault ab';
    expect(hasToolCallMarkup(partial)).toBe(true);
    expect(stripToolCallMarkup(partial)).toBe("Checking.");
  });

  it("notices stray closers on their own", () => {
    expect(hasToolCallMarkup("Done.\n</invoke>")).toBe(true);
    expect(stripToolCallMarkup("Done.\n</invoke>")).toBe("Done.");
  });

  it("leaves ordinary answers alone", () => {
    expect(hasToolCallMarkup("Use `a < b` and <b>bold</b> [[x]].")).toBe(false);
  });
});
