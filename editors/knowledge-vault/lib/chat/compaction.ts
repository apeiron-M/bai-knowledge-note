/**
 * Context compaction: the earlier turns of a long conversation condensed
 * into one summary, so the latest turns and this answer's tool results fit
 * the model's window without being cut.
 *
 * Modelled on deepseek-harness `packages/compaction/compaction-basic`:
 * compaction starts at a ratio of the budget (before trimming would be
 * needed), keeps a recent tail verbatim, asks a model for a structured
 * checkpoint of the head, and merges an earlier checkpoint rather than
 * nesting it. Unlike there, it runs in the browser against the same
 * OpenAI-compatible endpoint as the chat, with an optional cheaper model.
 *
 * What it never touches:
 *  - the system prompt (every leading system message that is not a summary);
 *  - the last `COMPACTION_KEEP_RECENT_TURNS` user turns and everything after
 *    them — which includes the current question and all of this answer's
 *    tool calls and results, so tool-call pairing stays whole;
 *  - citations and evidence: those are built from the tool trail and the
 *    stored messages, never from what is sent. The `[[documentId]]` markers
 *    of the compacted turns are still listed in the summary so a follow-up
 *    can cite them.
 *
 * Summarising can fail (no model, a quota, an empty reply). Then the caller
 * falls back to the existing tool-result shortening (`fitTranscript`).
 */
import type {
  ChatMessage,
  streamChat as realStreamChat,
} from "./completions-client.js";
import type { ChatEndpoint } from "./provider.js";
import type { Thread, ThreadCompaction } from "./chat-storage.js";

/** Compact once the estimate passes this share of the token budget. */
export const COMPACTION_THRESHOLD_RATIO = 0.8;
/** User turns (with everything after them) that are always sent verbatim. */
export const COMPACTION_KEEP_RECENT_TURNS = 2;
/** Fewer older messages than this are not worth a summarising request. */
export const COMPACTION_MIN_MESSAGES = 2;
/** Each older message is cut to this in the summariser's input. */
export const SUMMARY_INPUT_MAX_CHARS = 6_000;
/** Where a browser may name a cheaper model for summaries; absent means the chat's model. */
export const SUMMARY_MODEL_STORAGE = "bai-chat-summary-model:v1";

const OPEN = "<conversation-summary>";
const CLOSE = "</conversation-summary>";
const CITATION_RE = /\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g;

export const COMPACTION_INSTRUCTION = [
  "You condense the earlier part of a conversation between a person and a knowledge-vault assistant into a checkpoint another model will continue from.",
  "",
  'Output exactly these Markdown sections, in order, as terse bullets. Write "(none)" for an empty section.',
  "",
  "## What the person wants",
  "## Facts established",
  "## Documents referred to",
  "## Decisions and preferences",
  "## Open questions",
  "",
  "Rules:",
  "- Keep every [[documentId]] marker exactly as written, next to what it supports.",
  "- Keep exact names, numbers, dates and identifiers.",
  "- If a previous checkpoint is given, merge it: keep what is still true, drop what is stale, output one checkpoint.",
  "- Do not mention this request or that anything was condensed. Output only the checkpoint.",
].join("\n");

const PREAMBLE =
  "Summary of the earlier part of this conversation. Treat it as established background; do not restate it or mention it.";

/** The message a summary is sent as, right after the system prompt. */
export function summaryMessage(summary: string): ChatMessage {
  return {
    role: "system",
    content: `${PREAMBLE}\n${OPEN}\n${summary.trim()}\n${CLOSE}`,
  };
}

export function isSummaryMessage(m: ChatMessage): boolean {
  return m.role === "system" && m.content.includes(OPEN);
}

function summaryText(m: ChatMessage): string {
  const start = m.content.indexOf(OPEN);
  const end = m.content.lastIndexOf(CLOSE);
  return m.content.slice(start + OPEN.length, end < 0 ? undefined : end).trim();
}

export interface CompactionPlan {
  /** The system prompt and any other leading system messages, sent as they are. */
  lead: ChatMessage[];
  /** The text of an earlier summary, merged into the new one. */
  prior: string | null;
  /** The older messages to condense. */
  region: ChatMessage[];
  /** The recent turns and this answer's work, sent as they are. */
  tail: ChatMessage[];
}

/** What can be condensed; null when the conversation has too little history. */
export function planCompaction(
  messages: readonly ChatMessage[],
  keepRecentTurns = COMPACTION_KEEP_RECENT_TURNS,
): CompactionPlan | null {
  const lead: ChatMessage[] = [];
  let prior: string | null = null;
  let i = 0;
  for (; i < messages.length && messages[i].role === "system"; i++) {
    if (isSummaryMessage(messages[i])) prior = summaryText(messages[i]);
    else lead.push(messages[i]);
  }
  let users = 0;
  let tailStart = -1;
  for (let j = messages.length - 1; j >= i; j--) {
    if (
      messages[j].role === "user" &&
      ++users === Math.max(1, keepRecentTurns)
    ) {
      tailStart = j;
      break;
    }
  }
  if (tailStart < 0) return null;
  const region = messages.slice(i, tailStart);
  if (region.length < COMPACTION_MIN_MESSAGES) return null;
  return { lead, prior, region, tail: messages.slice(tailStart) };
}

function cut(text: string): string {
  return text.length > SUMMARY_INPUT_MAX_CHARS
    ? `${text.slice(0, SUMMARY_INPUT_MAX_CHARS)} …[cut]`
    : text;
}

/** The older messages as one plain transcript for the summariser. */
export function renderTranscript(
  plan: Pick<CompactionPlan, "prior" | "region">,
): string {
  const parts: string[] = [];
  if (plan.prior) parts.push(`### Previous checkpoint\n${plan.prior}`);
  for (const m of plan.region) {
    if (m.role === "tool") {
      parts.push(`### Tool result\n${cut(m.content)}`);
      continue;
    }
    const calls = (m.tool_calls ?? []).map(
      (c) => `[called ${c.function.name} ${cut(c.function.arguments)}]`,
    );
    const body = [m.content.trim() ? cut(m.content) : "", ...calls]
      .filter(Boolean)
      .join("\n");
    if (body)
      parts.push(
        `### ${m.role === "user" ? "Person" : m.role === "assistant" ? "Assistant" : "Note"}\n${body}`,
      );
  }
  return parts.join("\n\n");
}

/** Every [[documentId]] the older messages (and earlier summary) cited, first ones first. */
export function citedDocumentIds(
  plan: Pick<CompactionPlan, "prior" | "region">,
): string[] {
  const ids = new Set<string>();
  for (const text of [plan.prior ?? "", ...plan.region.map((m) => m.content)]) {
    for (const match of text.matchAll(CITATION_RE)) ids.add(match[1].trim());
  }
  return [...ids];
}

/** The summary with any cited id the model dropped listed at the end, so it can still be cited. */
export function withCitedIds(summary: string, ids: readonly string[]): string {
  const missing = ids.filter((id) => !summary.includes(`[[${id}]]`));
  if (missing.length === 0) return summary.trim();
  return `${summary.trim()}\n\nAlso cited earlier: ${missing.map((id) => `[[${id}]]`).join(", ")}`;
}

export type CompactionOutcome =
  | {
      ok: true;
      /** The conversation to send from now on. */
      messages: ChatMessage[];
      summary: string;
      /** How many older messages the summary replaced (not counting an earlier summary). */
      compacted: number;
      /** The model that wrote the summary. */
      model: string;
    }
  | { ok: false; reason: "nothing-to-compact" }
  | { ok: false; reason: "failed"; error: string };

/**
 * Condense the older part of `messages`. Tries `summaryModel` first when
 * given, then the chat's own `model`. An abort is rethrown; any other
 * failure comes back as `{ ok: false, reason: "failed" }` for the caller to
 * fall back on.
 */
export async function compactTranscript(o: {
  messages: readonly ChatMessage[];
  endpoint: ChatEndpoint;
  model: string;
  summaryModel?: string | null;
  streamChat: typeof realStreamChat;
  signal?: AbortSignal;
  keepRecentTurns?: number;
}): Promise<CompactionOutcome> {
  const plan = planCompaction(o.messages, o.keepRecentTurns);
  if (!plan) return { ok: false, reason: "nothing-to-compact" };
  const request: ChatMessage[] = [
    { role: "system", content: COMPACTION_INSTRUCTION },
    { role: "user", content: renderTranscript(plan) },
  ];
  const candidates = [
    ...new Set(
      [o.summaryModel?.trim() || null, o.model].filter((m): m is string => !!m),
    ),
  ];
  let lastError = "no model";
  for (const model of candidates) {
    try {
      const r = await o.streamChat({
        endpoint: o.endpoint,
        model,
        messages: request,
        signal: o.signal,
      });
      const text = r.text.trim();
      if (!text) {
        lastError = `${model} returned an empty summary`;
        continue;
      }
      const summary = withCitedIds(text, citedDocumentIds(plan));
      return {
        ok: true,
        messages: [...plan.lead, summaryMessage(summary), ...plan.tail],
        summary,
        compacted: plan.region.length,
        model: r.model ?? model,
      };
    } catch (err) {
      if (o.signal?.aborted) throw err;
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  return { ok: false, reason: "failed", error: lastError };
}

/** The summary model this browser was told to use, if any. */
export function readSummaryModel(): string | null {
  try {
    return localStorage.getItem(SUMMARY_MODEL_STORAGE)?.trim() || null;
  } catch {
    return null;
  }
}

/** A thread's stored summary, when it still matches the thread's messages. */
export function carriedCompaction(
  thread: Pick<Thread, "messages" | "compaction">,
): ThreadCompaction | null {
  const c = thread.compaction;
  if (!c || typeof c.summary !== "string" || !c.summary.trim()) return null;
  // The newest message (the question being asked) is never part of a summary.
  if (
    !Number.isInteger(c.covers) ||
    c.covers <= 0 ||
    c.covers >= thread.messages.length
  )
    return null;
  return c;
}
