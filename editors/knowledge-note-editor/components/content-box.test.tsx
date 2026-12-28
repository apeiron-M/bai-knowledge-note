import "../../shared/test/browser-globals.js";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { ContentBox } from "./content-box.js";

/** Leaves the box with this text in it, as a click on anything else does. */
function leaveWith(value: string) {
  const onSave = vi.fn();
  const box = ContentBox({ text: "old", onSave }) as ReactElement<{
    onBlur: (e: { target: { value: string } }) => void;
  }>;
  box.props.onBlur({ target: { value } });
  return onSave;
}

describe("leaving the note's text", () => {
  it("saves what was typed", () => {
    expect(leaveWith("new").mock.calls).toEqual([["new"]]);
  });

  it("saves nothing when nothing changed", () => {
    expect(leaveWith("old")).not.toHaveBeenCalled();
  });
});
