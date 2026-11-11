import "../../shared/test/browser-globals.js";
import { describe, expect, it, vi } from "vitest";
import { runAgentLoop } from "./use-chat.js";
import { COMPACTION_INSTRUCTION } from "../lib/chat/compaction.js";
import type { ChatMessage } from "../lib/chat/completions-client.js";
import { endpointFor } from "../lib/chat/provider.js";

const ENDPOINT = endpointFor({ kind: "openrouter", key: "k" })!;
const base = { endpoint: ENDPOINT, model: "m", driveId: "d" };
const reply = (text: string) => ({
  text,
  toolCalls: [],
  finishReason: "stop",
  model: null,
});
const isSummaryRequest = (call: unknown[]) =>
  (call[0] as { messages: ChatMessage[] }).messages[0].content ===
  COMPACTION_INSTRUCTION;

/** Three turns of about 20k tokens in all: small for the default limit, large for a 16k model. */
const conversation: ChatMessage[] = [
  { role: "system", content: "You are the vault assistant." },
  { role: "user", content: "first" },
  { role: "assistant", content: "x ".repeat(35_000) },
  { role: "user", content: "second" },
  { role: "assistant", content: "short" },
  { role: "user", content: "third" },
];

describe("the context ceiling follows the model", () => {
  it("compacts for a small model what the default limit lets through", async () => {
    const small = vi
      .fn()
      .mockResolvedValueOnce(reply("- earlier"))
      .mockResolvedValue(reply("ok"));
    const r = await runAgentLoop({
      ...base,
      contextCeilingTokens: 12_000,
      messages: conversation,
      deps: { streamChat: small, executeTool: vi.fn() } as never,
    });
    expect(isSummaryRequest(small.mock.calls[0])).toBe(true);
    expect(r.trail[0].summary).toBe(
      "the conversation was nearing this model's limit (12k tokens) — summarised 2 earlier messages with m",
    );

    const roomy = vi.fn().mockResolvedValue(reply("ok"));
    await runAgentLoop({
      ...base,
      messages: conversation,
      deps: { streamChat: roomy, executeTool: vi.fn() } as never,
    });
    expect(roomy.mock.calls.some(isSummaryRequest)).toBe(false);
  });
});
