import { useMemo, useSyncExternalStore } from "react";
import { loadThreads, THREADS_CHANGED, type Thread } from "../lib/chat/chat-storage.js";

/** What the sidebar and the palette need of a chat: no messages. */
export type ChatSummary = Pick<Thread, "id" | "title" | "updatedAt">;

const summarize = (threads: Thread[]): ChatSummary[] =>
  threads.map(({ id, title, updatedAt }) => ({ id, title, updatedAt }));

// Read the potentially large history only on a change. A pointer-only event
// must also render DriveExplorer so the sidebar marks the active conversation.
function chatStore(driveId: string | null | undefined) {
  const readChats = () => driveId ? summarize(loadThreads(driveId)) : [];
  let snapshot = readChats();
  const getSnapshot = () => snapshot;
  const subscribe = (notify: () => void) => {
    if (!driveId) return () => {};
    const read = () => {
      snapshot = readChats();
      notify();
    };
    const onChange = (event: Event) => {
      if (!(event instanceof CustomEvent) || event.detail === driveId) read();
    };
    window.addEventListener(THREADS_CHANGED, onChange);
    window.addEventListener("storage", read);
    read(); // Include changes between render and subscription.
    return () => {
      window.removeEventListener(THREADS_CHANGED, onChange);
      window.removeEventListener("storage", read);
    };
  };
  return { subscribe, getSnapshot };
}

export function useRecentChats(driveId: string | null | undefined): ChatSummary[] {
  const store = useMemo(() => chatStore(driveId), [driveId]);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
