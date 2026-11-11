import "../../shared/test/browser-globals.js";
import { describe, expect, it, vi } from "vitest";
import {
  CONTEXT_CEILING_TOKENS,
  EMPTY_ANSWER_NOTE,
  EMPTY_ANSWER_RETRY,
  runAgentLoop,
} from "./use-chat.js";
import {
  ProviderError,
  type ChatMessage,
} from "../lib/chat/completions-client.js";
import { endpointFor } from "../lib/chat/provider.js";

const ENDPOINT = endpointFor({ kind: "openrouter", key: "k" })!;
const base = { endpoint: ENDPOINT, model: "m", driveId: "d" };
const reply = (text: string) => ({
  text,
  toolCalls: [],
  finishReason: "stop",
  model: null,
});
const readNote = (id: string) => ({
  text: "",
  toolCalls: [
    {
      id: `call-${id}`,
      type: "function" as const,
      function: { name: "read_note", arguments: `{"documentId":"${id}"}` },
    },
  ],
  finishReason: "tool_calls",
  model: null,
});
const note = (id: string) => ({
  ok: true as const,
  summary: `read "${id}"`,
  data: {
    documentId: id,
    title: `Note ${id}`,
    documentType: "bai/knowledge-note",
    content: "The vault is about AI research.",
  },
});
const sentOf = (call: unknown[]) =>
  call[0] as { messages: ChatMessage[]; toolChoice?: string };

/** Verbatim from LFM 1.7B on "What is the vault about?". */
const SEEN = `<search_vault>
<parameter name="query">what is this vault about map of content hub overview</parameter>
<parameter name="limit">6</parameter>
</search>
</invoke>`;

describe("a model that writes its tool call as broken markup", () => {
  it("runs the call and never puts the markup in the answer", async () => {
    const streamChat = vi
      .fn()
      .mockResolvedValueOnce(reply(SEEN))
      .mockResolvedValue(reply("It is about AI research [[n1]]."));
    const executeTool = vi.fn().mockResolvedValue(note("n1"));
    const r = await runAgentLoop({
      ...base,
      messages: [{ role: "user", content: "What is the vault about?" }],
      deps: { streamChat, executeTool } as never,
    });
    expect(executeTool.mock.calls[0][0]).toBe("search_vault");
    expect(executeTool.mock.calls[0][1]).toEqual({
      query: "what is this vault about map of content hub overview",
      limit: 6,
    });
    expect(r.text).toBe("It is about AI research [[n1]].");
    expect(
      r.trail.some(
        (e) => e.summary === "model wrote 1 tool call as text — parsed and run",
      ),
    ).toBe(true);
  });

  it("strips markup from an answer written in a round without tools", async () => {
    const streamChat = vi
      .fn()
      .mockResolvedValueOnce(readNote("n1"))
      .mockResolvedValueOnce(reply("It is about AI research."))
      // The citation repair round runs without tools; the model answers with a call in it.
      .mockResolvedValue(
        reply(
          `It is about AI research [[n1]].\n<read_note>\n<parameter name="documentId">n1</parameter>\n</invoke>`,
        ),
      );
    const r = await runAgentLoop({
      ...base,
      messages: [{ role: "user", content: "What is the vault about?" }],
      deps: {
        streamChat,
        executeTool: vi.fn().mockResolvedValue(note("n1")),
      } as never,
    });
    expect(r.text).toBe("It is about AI research [[n1]].");
  });
});

describe("an empty final answer", () => {
  it("is asked for once more, without tools", async () => {
    const streamChat = vi
      .fn()
      .mockResolvedValueOnce(readNote("n1"))
      .mockResolvedValueOnce(reply(""))
      .mockResolvedValue(reply("It is about AI research [[n1]]."));
    const r = await runAgentLoop({
      ...base,
      messages: [{ role: "user", content: "What is in this vault?" }],
      deps: {
        streamChat,
        executeTool: vi.fn().mockResolvedValue(note("n1")),
      } as never,
    });
    expect(r.text).toBe("It is about AI research [[n1]].");
    const retry = sentOf(streamChat.mock.calls[2]);
    expect(retry.toolChoice).toBe("none");
    expect(retry.messages.at(-1)).toEqual({
      role: "system",
      content: EMPTY_ANSWER_RETRY,
    });
  });

  it("becomes an honest note, never an empty bubble, when the model stays silent", async () => {
    const streamChat = vi
      .fn()
      .mockResolvedValueOnce(readNote("n1"))
      .mockResolvedValue(reply(""));
    const r = await runAgentLoop({
      ...base,
      messages: [{ role: "user", content: "What is in this vault?" }],
      deps: {
        streamChat,
        executeTool: vi.fn().mockResolvedValue(note("n1")),
      } as never,
    });
    expect(r.text).toBe(EMPTY_ANSWER_NOTE);
    expect(streamChat.mock.calls.length).toBeLessThanOrEqual(5);
  });

  it("treats a reply that was only unrunnable markup as empty", async () => {
    const junk = reply("<tool_call>???</tool_call>");
    const streamChat = vi
      .fn()
      .mockResolvedValueOnce(readNote("n1"))
      .mockResolvedValue(junk);
    const r = await runAgentLoop({
      ...base,
      messages: [{ role: "user", content: "What is in this vault?" }],
      deps: {
        streamChat,
        executeTool: vi.fn().mockResolvedValue(note("n1")),
      } as never,
    });
    expect(r.text).not.toContain("<");
    expect(r.text.trim()).not.toBe("");
  });
});

describe("a request that is too big however it is shortened", () => {
  const huge = "z".repeat(Math.ceil(CONTEXT_CEILING_TOKENS * 3.5) + 1000);

  it("is sent once without a pointless 'shortened 0' step", async () => {
    const streamChat = vi.fn().mockResolvedValue(reply("ok"));
    const r = await runAgentLoop({
      ...base,
      messages: [{ role: "user", content: huge }],
      deps: { streamChat, executeTool: vi.fn() } as never,
    });
    expect(r.trail.filter((e) => e.summary.includes("shortened"))).toEqual([]);
  });

  it("fails at once when the model's window is full and nothing can be shortened", async () => {
    const full = new ProviderError(
      400,
      "This model's maximum context length is 8192 tokens",
      "",
    );
    const streamChat = vi.fn().mockRejectedValue(full);
    const onTrail = vi.fn();
    await expect(
      runAgentLoop({
        ...base,
        messages: [{ role: "user", content: "q" }],
        onTrail,
        deps: { streamChat, executeTool: vi.fn() } as never,
      }),
    ).rejects.toBe(full);
    expect(streamChat).toHaveBeenCalledTimes(1);
    expect(onTrail).not.toHaveBeenCalled();
  });
});
