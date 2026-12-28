import type { Ref } from "react";

/**
 * The box a note's text is written in. Leaving it saves what changed and
 * nothing more: the topics and the other fields are used while it is open, so
 * only Done ends the editing.
 */
export function ContentBox({
  text,
  onSave,
  boxRef,
}: {
  text: string;
  onSave: (text: string) => void;
  boxRef?: Ref<HTMLTextAreaElement>;
}) {
  return (
    <textarea
      ref={boxRef}
      className="ne-sheetedit"
      defaultValue={text}
      placeholder="Write your note content here... (supports markdown)"
      rows={20}
      autoFocus
      onBlur={(e) => {
        if (e.target.value !== text) onSave(e.target.value);
      }}
    />
  );
}
