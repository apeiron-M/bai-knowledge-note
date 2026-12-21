import { beforeEach, expect, it } from "vitest";
import { mountHook, update } from "../../shared/test/mount-hook.js";
import { saveThread, writeCurrentThreadId } from "../lib/chat/chat-storage.js";
import { useChat } from "./use-chat.js";
import { useRecentChats } from "./use-recent-chats.js";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

function seed(drive: string, id: string) {
  saveThread(drive, { id, title: id, updatedAt: "2026-09-01", messages: [] });
  writeCurrentThreadId(drive, id);
}

it("restores the current thread on the first commit and switches vaults without an old thread", async () => {
  seed("one", "first");
  seed("two", "second");
  const chat = await mountHook((driveId: string) =>
    useChat({ driveId, model: "", endpoint: null, systemPrompt: "" }), "one");
  expect(chat.commits[0].thread?.id).toBe("first");
  await chat.render("two");
  expect(chat.current().threads.map((t) => t.id)).toEqual(["second"]);
  expect(chat.current().thread?.id).toBe("second");
  await update(chat.current().newThread);
  await chat.render("two");
  expect(chat.current().thread).toBeNull();
  await chat.render("one");
  expect(chat.current().thread?.id).toBe("first");
});

it("refreshes on current-thread and cross-tab changes, ignoring other vaults", async () => {
  const view = await mountHook((drive: string) => useRecentChats(drive), "one");
  const empty = view.current();
  await update(() => seed("two", "other"));

  expect(view.current()).toBe(empty);
  await update(() => seed("one", "mine"));
  expect(view.current().map((t) => t.title)).toEqual(["mine"]);
  const before = view.commits.length;
  await update(() => writeCurrentThreadId("one", null));
  expect(view.commits.length).toBeGreaterThan(before);
  await view.render("two");
  expect(view.current().map((t) => t.title)).toEqual(["other"]);
  await update(() => {
    localStorage.clear();
    window.dispatchEvent(new Event("storage"));
  });
  expect(view.current()).toEqual([]);
});
