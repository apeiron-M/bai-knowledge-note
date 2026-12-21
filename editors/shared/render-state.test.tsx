import { expect, it, vi } from "vitest";
import { mountHook, update } from "./test/mount-hook.js";
import { sameDriveNode, useStableList } from "./use-stable-list.js";
import { useDraft } from "../scope-of-work/components/ui.js";
import { useEventCallback } from "./use-event-callback.js";
import { useDialogFocus } from "./use-dialog-focus.js";

it("keeps list and callback identities while reading the latest committed data", async () => {
  const view = await mountHook((name: string) => ({
    list: useStableList([{ id: "1", name }], sameDriveNode),
    read: useEventCallback(() => name),
  }), "first");
  const { list, read } = view.current();
  await view.render("first");
  expect(view.current().list).toBe(list);
  await view.render("renamed");
  expect(view.current().list).not.toBe(list);
  expect(view.current().read).toBe(read);
  expect(read()).toBe("renamed");
});

it("keeps a local draft through unrelated updates and commits changed document values immediately", async () => {
  const view = await mountHook((value: string) => useDraft(value), "first");
  await update(() => view.current()[1]("typing"));
  await view.render("first");
  expect(view.current()[0]).toBe("typing");
  const before = view.commits.length;
  await view.render("remote");
  expect(view.commits.slice(before).map(([v]) => v)).toEqual(["remote"]);
});

it("focuses once after opening and cancels pending focus on close or form replacement", async () => {
  vi.useFakeTimers();
  try {
    const focus = vi.fn();
    const field = { current: { focus } };
    const dialog = await mountHook((form: string) => useDialogFocus(!!form, field, form), "one");
    vi.advanceTimersByTime(40);
    await dialog.render("");
    vi.advanceTimersByTime(50);
    expect(focus).not.toHaveBeenCalled();
    await dialog.render("two");
    vi.advanceTimersByTime(40);
    await dialog.render("three");
    vi.advanceTimersByTime(49);
    expect(focus).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(focus).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
