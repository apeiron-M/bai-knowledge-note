import "../../../shared/test/browser-globals.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COMPACTION_INSTRUCTION,
  SUMMARY_INPUT_MAX_CHARS,
  SUMMARY_MODEL_STORAGE,
  carriedCompaction,
  citedDocumentIds,
  compactTranscript,
  isSummaryMessage,
  planCompaction,
  readSummaryModel,
  renderTranscript,
  summaryMessage,
  withCitedIds,
} from "./compaction.js";
import { ProviderError, type ChatMessage } from "./completions-client.js";
import { endpointFor } from "./provider.js";

const ENDPOINT = endpointFor({ kind: "openrouter", key: "k" })!;
const sys: ChatMessage = {
  role: "system",
  content: "You are the vault assistant.",
};
const u = (content: string): ChatMessage => ({ role: "user", content });
const a = (content: string): ChatMessage => ({ role: "assistant", content });
const answer = (text: string, model: string | null = null) => ({
  text,
  toolCalls: [],
  finishReason: "stop",
  model,
});

/** Three finished turns and a fourth question being answered with a tool. */
const conversation: ChatMessage[] = [
  sys,
  u("what is the roadmap?"),
  a("The roadmap has three phases [[road-1]]."),
  u("who owns phase two?"),
  a("Alice owns it [[owners]]."),
  u("and phase three?"),
  a("Bob [[owners]]."),
  u("summarise the risks"),
  {
    role: "assistant",
    content: "",
    tool_calls: [
      {
        id: "c1",
        type: "function",
        function: { name: "read_note", arguments: '{"documentId":"risks"}' },
      },
    ],
  },
  { role: "tool", tool_call_id: "c1", content: '{"title":"Risks"}' },
];

afterEach(() => localStorage.clear());

describe("planCompaction", () => {
  it("keeps the system prompt and the last two user turns, with this answer's tool work", () => {
    const plan = planCompaction(conversation)!;
    expect(plan.lead).toEqual([sys]);
    expect(plan.prior).toBeNull();
    expect(plan.region).toEqual(conversation.slice(1, 5));
    expect(plan.tail).toEqual(conversation.slice(5));
    expect(plan.tail.at(-1)).toMatchObject({
      role: "tool",
      tool_call_id: "c1",
    });
  });

  it("finds nothing to condense in a short conversation", () => {
    expect(planCompaction([sys, u("hi")])).toBeNull();
    expect(planCompaction([sys, u("a"), a("b"), u("c")])).toBeNull();
  });

  it("reads an earlier summary as the prior checkpoint, not as history", () => {
    const plan = planCompaction([
      sys,
      summaryMessage("- old facts"),
      ...conversation.slice(1),
    ])!;
    expect(plan.lead).toEqual([sys]);
    expect(plan.prior).toBe("- old facts");
    expect(plan.region.some(isSummaryMessage)).toBe(false);
  });
});

describe("the summariser's input", () => {
  it("renders turns, tool calls and the prior checkpoint, cutting long messages", () => {
    const long = "x".repeat(SUMMARY_INPUT_MAX_CHARS + 50);
    const text = renderTranscript({
      prior: "- earlier",
      region: [u(long), conversation[8], conversation[9]],
    });
    expect(text).toContain("### Previous checkpoint\n- earlier");
    expect(text).toContain("…[cut]");
    expect(text).toContain('[called read_note {"documentId":"risks"}]');
    expect(text).toContain("### Tool result");
  });

  it("collects every cited id once and lists those the summary dropped", () => {
    const ids = citedDocumentIds({
      prior: "see [[p1]]",
      region: conversation.slice(1, 7),
    });
    expect(ids).toEqual(["p1", "road-1", "owners"]);
    expect(withCitedIds("Roadmap [[road-1]].", ids)).toBe(
      "Roadmap [[road-1]].\n\nAlso cited earlier: [[p1]], [[owners]]",
    );
    expect(withCitedIds("All [[p1]] [[road-1]] [[owners]]", ids)).toBe(
      "All [[p1]] [[road-1]] [[owners]]",
    );
  });
});

describe("compactTranscript", () => {
  it("replaces the older turns with one summary message after the system prompt", async () => {
    const streamChat = vi
      .fn()
      .mockResolvedValue(answer("- roadmap in three phases [[road-1]]"));
    const r = await compactTranscript({
      messages: conversation,
      endpoint: ENDPOINT,
      model: "big",
      streamChat,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.compacted).toBe(4);
    expect(r.model).toBe("big");
    expect(r.messages[0]).toBe(sys);
    expect(isSummaryMessage(r.messages[1])).toBe(true);
    expect(r.messages[1].content).toContain("[[owners]]");
    expect(r.messages.slice(2)).toEqual(conversation.slice(5));
    // No tools offered: a summary is text only.
    const call = streamChat.mock.calls[0][0] as {
      tools?: unknown;
      messages: ChatMessage[];
    };
    expect(call.tools).toBeUndefined();
    expect(call.messages[0].content).toBe(COMPACTION_INSTRUCTION);
  });

  it("uses the summary model first and falls back to the chat's model", async () => {
    const streamChat = vi
      .fn()
      .mockRejectedValueOnce(new ProviderError(404, "no such model", ""))
      .mockResolvedValueOnce(answer("- summary"));
    const r = await compactTranscript({
      messages: conversation,
      endpoint: ENDPOINT,
      model: "big",
      summaryModel: "cheap",
      streamChat,
    });
    expect(
      streamChat.mock.calls.map((c) => (c[0] as { model: string }).model),
    ).toEqual(["cheap", "big"]);
    expect(r).toMatchObject({ ok: true, model: "big" });
  });

  it("reports a failure when every model fails or answers nothing", async () => {
    const streamChat = vi.fn().mockResolvedValue(answer("  "));
    const r = await compactTranscript({
      messages: conversation,
      endpoint: ENDPOINT,
      model: "big",
      streamChat,
    });
    expect(r).toEqual({
      ok: false,
      reason: "failed",
      error: "big returned an empty summary",
    });
  });

  it("does not ask a model when there is nothing to condense", async () => {
    const streamChat = vi.fn();
    const r = await compactTranscript({
      messages: [sys, u("hi")],
      endpoint: ENDPOINT,
      model: "big",
      streamChat,
    });
    expect(r).toEqual({ ok: false, reason: "nothing-to-compact" });
    expect(streamChat).not.toHaveBeenCalled();
  });

  it("lets a stop through instead of falling back", async () => {
    const ctrl = new AbortController();
    const streamChat = vi.fn().mockImplementation(() => {
      ctrl.abort();
      return Promise.reject(new DOMException("Aborted", "AbortError"));
    });
    await expect(
      compactTranscript({
        messages: conversation,
        endpoint: ENDPOINT,
        model: "big",
        summaryModel: "cheap",
        streamChat,
        signal: ctrl.signal,
      }),
    ).rejects.toThrow("Aborted");
    expect(streamChat).toHaveBeenCalledTimes(1);
  });
});

describe("settings and stored summaries", () => {
  it("reads the summary model a browser was given", () => {
    expect(readSummaryModel()).toBeNull();
    localStorage.setItem(SUMMARY_MODEL_STORAGE, " openai/gpt-mini ");
    expect(readSummaryModel()).toBe("openai/gpt-mini");
  });

  it("carries a stored summary only while it still fits the thread", () => {
    const messages = [
      { role: "user" as const, content: "a" },
      { role: "assistant" as const, content: "b" },
      { role: "user" as const, content: "c" },
    ];
    const compaction = {
      summary: "- s",
      covers: 2,
      model: "m",
      at: "2026-11-11T00:00:00Z",
    };
    expect(carriedCompaction({ messages, compaction })).toEqual(compaction);
    expect(
      carriedCompaction({ messages: messages.slice(0, 2), compaction }),
    ).toBeNull();
    expect(
      carriedCompaction({
        messages,
        compaction: { ...compaction, summary: " " },
      }),
    ).toBeNull();
    expect(carriedCompaction({ messages })).toBeNull();
  });
});
