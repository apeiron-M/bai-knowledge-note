import "../../shared/test/browser-globals.js";
import { describe, expect, it, vi } from "vitest";
import { runAgentLoop } from "./use-chat.js";
import {
  COMPACTION_INSTRUCTION,
  isSummaryMessage,
} from "../lib/chat/compaction.js";
import {
  ProviderError,
  type ChatMessage,
} from "../lib/chat/completions-client.js";
import { endpointFor } from "../lib/chat/provider.js";

const ENDPOINT = endpointFor({ kind: "openrouter", key: "k" })!;
const base = { endpoint: ENDPOINT, model: "m", driveId: "d" };
const answer = (text: string) => ({
  text,
  toolCalls: [],
  finishReason: "stop",
  model: null,
});
const sys: ChatMessage = {
  role: "system",
  content: "You are the vault assistant.",
};

/** Two long finished turns, then the question being asked: well past the compaction threshold. */
const long = (n: number) => `${"word ".repeat(30_000)} [[doc-${n}]]`;
const longConversation: ChatMessage[] = [
  sys,
  { role: "user", content: "first question" },
  { role: "assistant", content: long(1) },
  { role: "user", content: "second question" },
  { role: "assistant", content: long(2) },
  { role: "user", content: "third question" },
  { role: "assistant", content: "short answer" },
  { role: "user", content: "and now?" },
];
const isSummaryRequest = (call: unknown[]) =>
  (call[0] as { messages: ChatMessage[] }).messages[0].content ===
  COMPACTION_INSTRUCTION;

describe("context compaction in the agent loop", () => {
  it("summarises older turns before asking, keeping the system prompt and recent turns", async () => {
    const streamChat = vi
      .fn()
      .mockResolvedValueOnce(
        answer("- two long answers about [[doc-1]] and [[doc-2]]"),
      )
      // Later rounds (the loop's own nudges) answer the same.
      .mockResolvedValue(answer("Here it is."));
    const r = await runAgentLoop({
      ...base,
      summaryModel: "cheap",
      messages: longConversation,
      deps: { streamChat, executeTool: vi.fn() } as never,
    });
    expect(r.text).toBe("Here it is.");
    expect(isSummaryRequest(streamChat.mock.calls[0])).toBe(true);
    expect((streamChat.mock.calls[0][0] as { model: string }).model).toBe(
      "cheap",
    );
    const sent = streamChat.mock.calls[1][0] as {
      messages: ChatMessage[];
      model: string;
    };
    expect(sent.model).toBe("m");
    expect(sent.messages[0]).toEqual(sys);
    expect(isSummaryMessage(sent.messages[1])).toBe(true);
    expect(sent.messages.slice(2)).toEqual(longConversation.slice(5));
    expect(r.compaction).toMatchObject({ compacted: 4, model: "cheap" });
    expect(r.trail[0].summary).toBe(
      "the conversation was nearing this model's limit (96k tokens) — summarised 4 earlier messages with cheap",
    );
    // Once per answer: later rounds send the compacted conversation without summarising again.
    expect(streamChat.mock.calls.slice(1).some(isSummaryRequest)).toBe(false);
  });

  it("goes on with the whole conversation when the summary cannot be written", async () => {
    const streamChat = vi
      .fn()
      .mockRejectedValueOnce(new ProviderError(402, "Insufficient credits", ""))
      .mockResolvedValue(answer("Answered anyway."));
    const r = await runAgentLoop({
      ...base,
      messages: longConversation,
      deps: { streamChat, executeTool: vi.fn() } as never,
    });
    expect(r.text).toBe("Answered anyway.");
    expect(r.compaction).toBeUndefined();
    expect(
      (streamChat.mock.calls[1][0] as { messages: ChatMessage[] }).messages,
    ).toEqual(longConversation);
    expect(r.trail[0]).toMatchObject({
      ok: false,
      error: "OpenRouter 402: Insufficient credits",
    });
    expect(r.trail[0].summary).toContain(
      "could not summarise earlier messages, shortening instead",
    );
  });

  it("summarises when the model says its window is full, then asks again", async () => {
    const short: ChatMessage[] = [
      sys,
      { role: "user", content: "a" },
      { role: "assistant", content: "b" },
      { role: "user", content: "c" },
      { role: "assistant", content: "d" },
      { role: "user", content: "e" },
    ];
    const streamChat = vi
      .fn()
      .mockRejectedValueOnce(
        new ProviderError(
          400,
          "This model's maximum context length is 8192 tokens",
          "",
        ),
      )
      .mockResolvedValueOnce(answer("- a and b"))
      .mockResolvedValue(answer("Done."));
    const r = await runAgentLoop({
      ...base,
      messages: short,
      deps: { streamChat, executeTool: vi.fn() } as never,
    });
    expect(r.text).toBe("Done.");
    expect(isSummaryRequest(streamChat.mock.calls[1])).toBe(true);
    expect(
      (streamChat.mock.calls[2][0] as { messages: ChatMessage[] }).messages,
    ).toHaveLength(5);
    expect(r.compaction).toMatchObject({ compacted: 2 });
  });

  it("leaves a short conversation alone", async () => {
    const streamChat = vi.fn().mockResolvedValue(answer("Hi"));
    const r = await runAgentLoop({
      ...base,
      messages: [sys, { role: "user", content: "hi" }],
      deps: { streamChat, executeTool: vi.fn() } as never,
    });
    expect(streamChat).toHaveBeenCalledTimes(1);
    expect(r.compaction).toBeUndefined();
  });
});
