import type { Topic } from "document-models/knowledge-note";

/** What to do with a typed topic: the model refuses a name the note has. */
export function newTopic(
  topics: readonly Pick<Topic, "name">[],
  typed: string,
): { kind: "none" } | { kind: "add" | "taken"; name: string } {
  const name = typed.trim();
  if (!name) return { kind: "none" };
  const taken = topics.some((topic) => topic.name === name);
  return { kind: taken ? "taken" : "add", name };
}

export const topicTaken = (name: string) =>
  `“${name}” is already a topic of this note.`;
export const topicFailed = (name: string) =>
  `“${name}” was not added. Please try again.`;
