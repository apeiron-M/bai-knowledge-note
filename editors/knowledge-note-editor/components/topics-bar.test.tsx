import "../../shared/test/browser-globals.js";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { newTopic } from "../lib/new-topic.js";
import { TopicsBar } from "./topics-bar.js";

const topics = [{ id: "t1", name: "harbour", topicDocumentId: null }];
const bar = (editable: boolean) =>
  renderToStaticMarkup(
    <TopicsBar
      topics={topics}
      editable={editable}
      onAddTopic={() => {}}
      onRemoveTopic={() => {}}
    />,
  );

describe("a note's topics", () => {
  it("takes a new name, without the blanks around it", () => {
    expect(newTopic(topics, "  boats ")).toEqual({
      kind: "add",
      name: "boats",
    });
  });

  it("knows a name the note already has, which the model refuses", () => {
    expect(newTopic(topics, "harbour ")).toEqual({
      kind: "taken",
      name: "harbour",
    });
  });

  it("does nothing with an empty field", () => {
    expect(newTopic(topics, "  ")).toEqual({ kind: "none" });
  });

  it("offers adding and removing only while editing, with a visible ×", () => {
    expect(bar(false)).not.toContain("<button");
    expect(bar(false)).not.toContain("<input");
    const remove = /<button[^>]*>/.exec(bar(true))?.[0] ?? "";
    expect(remove).toContain('aria-label="Remove topic harbour"');
    // A phone has no pointer to hover with.
    expect(remove).not.toContain("opacity-0");
    expect(bar(true)).toContain('aria-label="Add a topic"');
  });
});
