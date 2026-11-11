/**
 * Browser-local chat history, scoped per drive.
 *
 * No document model: the vault is remote-first and anything modelled as a
 * document would sync to Switchboard, which is exactly what the user asked
 * this not to do. localStorage under `bai-chat:v1:<driveId>` follows the
 * existing `bai-graph-snapshot:v1:<driveId>` convention.
 *
 * Only user/assistant turns and citation stubs are persisted — never raw tool
 * payloads. Re-running a search costs ~0.4s; storing full note bodies would
 * exhaust the ~5MB budget within a few conversations.
 */
import type { WorkProposal } from "./work-changes.js";

export const MAX_THREADS = 20;
const TITLE_MAX = 60;

export interface Citation {
  documentId: string;
  title: string;
  /** `bai/knowledge-note`, `bai/moc`, `powerhouse/scopeofwork`, … when the tool that surfaced it said. */
  documentType?: string | null;
  /**
   * Set when the title is a what_changed claim rather than a title a tool
   * gave — the note's title as of that turn ("claim") or a past one ("then").
   * A later turn matches such a title exactly, never by prefix.
   */
  labelFrom?: "claim" | "then";
}

/** What backs one inline marker — see `lib/chat/evidence.ts`. */
export interface Evidence {
  documentId: string;
  /** The item inside the document the marker named, if any. */
  anchor: string | null;
  /** The supporting passage; null when none could be identified. */
  quote: string | null;
}

export interface StoredMessage {
  role: "user" | "assistant";
  content: string;
  /** Documents the answer cites inline, in order of first mention. */
  citations?: Citation[];
  /**
   * One entry per inline marker, in text order: the passage of the cited
   * document that supports the sentence, shown when the chip is hovered.
   * Absent on turns stored before this existed.
   */
  evidence?: Evidence[];
  /**
   * Documents the model read in full during this turn but did not cite.
   * Listed in the same Sources row after the cited ones, so the reader sees
   * everything the answer was generated from whatever the model's citing
   * discipline was on the day.
   */
  consulted?: Citation[];
  /**
   * Changes to scopes of work and work breakdowns the answer proposed — shown
   * as a card the person applies or cancels (work-changes.ts). What became of
   * each is kept apart, by proposal id (use-work-proposal.ts).
   */
  proposals?: WorkProposal[];
  /**
   * The what_changed period the conversation stood on after this turn: a
   * later question without a date reuses it (Addendum D3).
   */
  changesWindow?: { since: string; until: string | null };
}

/**
 * A summary standing in for the thread's oldest messages when it is sent to
 * the model (compaction.ts). The messages themselves stay stored and shown;
 * only what is sent shrinks.
 */
export interface ThreadCompaction {
  summary: string;
  /** How many of the thread's first messages the summary replaces. */
  covers: number;
  /** The model that wrote it. */
  model: string;
  at: string;
}

export interface Thread {
  id: string;
  title: string;
  updatedAt: string;
  messages: StoredMessage[];
  /** Absent until a conversation grew long enough to be condensed. */
  compaction?: ThreadCompaction;
}

const key = (driveId: string) => `bai-chat:v1:${driveId}`;

function isThread(v: unknown): v is Thread {
  if (!v || typeof v !== "object") return false;
  const t = v as Partial<Thread>;
  return (
    typeof t.id === "string" &&
    typeof t.title === "string" &&
    typeof t.updatedAt === "string" &&
    Array.isArray(t.messages)
  );
}

export function loadThreads(driveId: string): Thread[] {
  const raw = localStorage.getItem(key(driveId));
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // A single malformed entry must not take the whole history with it.
    return parsed.filter(isThread);
  } catch {
    return [];
  }
}

/** Fired on `window` (detail: the drive id) whenever a vault's chats change in this tab. */
export const THREADS_CHANGED = "bai-chat-threads";

function write(driveId: string, threads: Thread[]): void {
  try {
    localStorage.setItem(key(driveId), JSON.stringify(threads));
  } catch {
    // Over quota. Drop the older half and try once more; if that also fails,
    // history simply stays in memory for this session.
    const trimmed = threads.slice(
      0,
      Math.max(1, Math.floor(threads.length / 2)),
    );
    try {
      localStorage.setItem(key(driveId), JSON.stringify(trimmed));
    } catch {
      /* give up silently */
    }
  }
  // The sidebar's recent chats follow without reading the store on every render.
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(THREADS_CHANGED, { detail: driveId }));
  }
}

/** Upsert by id, most-recent-first, capped at MAX_THREADS. */
export function saveThread(driveId: string, thread: Thread): void {
  const others = loadThreads(driveId).filter((t) => t.id !== thread.id);
  const next = [thread, ...others]
    .sort((a, b) =>
      a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0,
    )
    .slice(0, MAX_THREADS);
  write(driveId, next);
}

export function deleteThread(driveId: string, threadId: string): void {
  write(
    driveId,
    loadThreads(driveId).filter((t) => t.id !== threadId),
  );
  if (readCurrentThreadId(driveId) === threadId)
    writeCurrentThreadId(driveId, null);
}

/*
 * Which thread is open. This is tab navigation state, not history, so it
 * lives in sessionStorage — like the search view's `bai-search-state`. It is
 * what lets the chat come back to the same conversation after the user opens
 * a cited note (which replaces the chat view) and closes it again.
 */
const currentKey = (driveId: string) => `bai-chat:current:v1:${driveId}`;

export function readCurrentThreadId(driveId: string): string | null {
  return sessionStorage.getItem(currentKey(driveId));
}

export function writeCurrentThreadId(
  driveId: string,
  threadId: string | null,
): void {
  if (threadId) sessionStorage.setItem(currentKey(driveId), threadId);
  else sessionStorage.removeItem(currentKey(driveId));
  // The sidebar marks the conversation on screen.
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(THREADS_CHANGED, { detail: driveId }));
  }
}

/** A thread's title is its opening question, first line, trimmed. */
export function threadTitleFrom(firstUserMessage: string): string {
  const line = firstUserMessage.split("\n")[0]?.trim() ?? "";
  if (!line) return "New chat";
  return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX)}…` : line;
}
