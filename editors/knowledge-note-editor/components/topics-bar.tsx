import { useState } from "react";
import { generateId } from "document-model/core";
import type { Topic } from "document-models/knowledge-note";
import { newTopic, topicFailed, topicTaken } from "../lib/new-topic.js";

type TopicsBarProps = {
  topics: Topic[];
  /** `onFailed` is told when the topic didn't reach the note. */
  onAddTopic: (id: string, name: string, onFailed: () => void) => void;
  onRemoveTopic: (id: string) => void;
  /** Remove and add only while editing — × on the read surface stole tab clicks. */
  editable?: boolean;
};

export function TopicsBar({
  topics,
  onAddTopic,
  onRemoveTopic,
  editable = true,
}: TopicsBarProps) {
  const [input, setInput] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  function handleAdd() {
    const topic = newTopic(topics, input);
    if (topic.kind === "none") return;
    if (topic.kind === "taken") {
      setProblem(topicTaken(topic.name));
      return;
    }
    onAddTopic(generateId(), topic.name, () => {
      // Give the name back, unless the next one is being typed.
      setInput((now) => now || topic.name);
      setProblem(topicFailed(topic.name));
    });
    setInput("");
    setProblem(null);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {topics.map((topic) => (
        <span
          key={topic.id}
          className="inline-flex items-center gap-1 rounded-full bg-[#cba6f7]/10 px-3 py-1 text-xs font-medium text-[#cba6f7]"
        >
          {topic.name}
          {editable && (
            <button
              type="button"
              onClick={() => onRemoveTopic(topic.id)}
              className="-my-1 -mr-2 px-2 py-1 text-[#cba6f7]/70 hover:text-[#cba6f7]!"
              aria-label={`Remove topic ${topic.name}`}
            >
              &times;
            </button>
          )}
        </span>
      ))}
      {editable && (
        <form
          className="inline-flex"
          onSubmit={(e) => {
            e.preventDefault();
            handleAdd();
          }}
        >
          <input
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setProblem(null);
            }}
            // Leaving the field adds the topic too: a typed name is never lost.
            onBlur={handleAdd}
            placeholder="Add topic…"
            aria-label="Add a topic"
            aria-invalid={problem !== null}
            className="w-24 rounded-full border border-dashed border-white/10 bg-transparent px-3 py-1 text-xs text-gray-400 outline-none placeholder:text-gray-600 focus:border-[#cba6f7]/40"
          />
        </form>
      )}
      {editable && problem && (
        <span role="alert" className="text-xs text-(--bai-warn)">
          {problem}
        </span>
      )}
    </div>
  );
}
