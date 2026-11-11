import "../../../shared/test/browser-globals.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CONTEXT_CEILING_MAX_TOKENS,
  CONTEXT_SAFETY_RATIO,
  DEFAULT_CONTEXT_CEILING_TOKENS,
  ceilingFor,
  clearContextLimits,
  contextLimitFor,
  knownContextWindow,
  lookUpContextWindow,
  windowOfListing,
  windowOfOllamaShow,
} from "./context-window.js";
import { endpointFor } from "./provider.js";

const OPENROUTER = endpointFor({ kind: "openrouter", key: "k" })!;
const OLLAMA = endpointFor({
  kind: "custom",
  baseUrl: "http://localhost:11434/v1",
  apiKey: null,
  model: "qwen3:14b",
  extraBody: null,
})!;
const VLLM = endpointFor({
  kind: "custom",
  baseUrl: "https://vllm.example.com/v1",
  apiKey: "t",
  model: "q",
  extraBody: null,
})!;
const CHATGPT = endpointFor({
  kind: "host",
  baseUrl: "http://127.0.0.1:4202/llm/v1",
  model: "gpt-6.1-sol",
  label: "gpt-6.1-sol on your ChatGPT plan",
  headers: { Authorization: "Bearer g" },
})!;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
/** A fetch answering by URL; anything unrouted is a 404. */
const routes = (
  table: Record<string, (init?: RequestInit) => Response | Promise<Response>>,
) =>
  vi.fn((url: string, init?: RequestInit) =>
    Promise.resolve(
      url in table ? table[url](init) : new Response("no", { status: 404 }),
    ),
  ) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

afterEach(() => clearContextLimits());

describe("the ceiling a window allows", () => {
  it("keeps room for the reply, caps huge windows and falls back to the old limit", () => {
    expect(ceilingFor(32_768)).toBe(Math.floor(32_768 * CONTEXT_SAFETY_RATIO));
    expect(ceilingFor(1_050_000)).toBe(CONTEXT_CEILING_MAX_TOKENS);
    expect(ceilingFor(null)).toBe(DEFAULT_CONTEXT_CEILING_TOKENS);
    expect(ceilingFor(0)).toBe(DEFAULT_CONTEXT_CEILING_TOKENS);
  });
});

describe("reading a size from what servers say", () => {
  it("reads each server family's field", () => {
    expect(
      windowOfListing({
        id: "a",
        context_length: 64_000,
        top_provider: { context_length: 32_000 },
      }),
    ).toBe(32_000);
    expect(windowOfListing({ id: "a", context_length: 64_000 })).toBe(64_000);
    expect(windowOfListing({ id: "a", max_model_len: 32_768 })).toBe(32_768);
    expect(windowOfListing({ id: "a", context_window: 131_072 })).toBe(131_072);
    expect(windowOfListing({ id: "a", max_context_length: 8_192 })).toBe(8_192);
    expect(windowOfListing({ id: "a", meta: { n_ctx_train: 4_096 } })).toBe(
      4_096,
    );
    expect(windowOfListing({ id: "a", owned_by: "library" })).toBeNull();
  });

  it("prefers Ollama's num_ctx, what the model really runs with, over the model's own maximum", () => {
    expect(
      windowOfOllamaShow({
        parameters: "temperature 0.7\nnum_ctx 16384",
        model_info: { "qwen3.context_length": 40_960 },
      }),
    ).toBe(16_384);
    expect(
      windowOfOllamaShow({
        model_info: {
          "general.architecture": "qwen3",
          "qwen3.context_length": 40_960,
        },
      }),
    ).toBe(40_960);
    expect(windowOfOllamaShow(null)).toBeNull();
  });

  it("knows OpenAI's models by name, with or without the route prefix", () => {
    expect(knownContextWindow("gpt-6.1-sol")).toBe(1_050_000);
    expect(knownContextWindow("openai/gpt-5.4-mini")).toBe(400_000);
    expect(knownContextWindow("gpt-5.2-chat")).toBe(128_000);
    expect(knownContextWindow("gpt-5.1-codex")).toBe(400_000);
    expect(knownContextWindow("gpt-4o-mini")).toBe(128_000);
    expect(knownContextWindow("o3")).toBe(200_000);
    expect(knownContextWindow("llama3.1")).toBeNull();
  });
});

describe("looking the window up per provider", () => {
  it("OpenRouter: the model's entry in the catalog", async () => {
    const f = routes({
      "https://openrouter.ai/api/v1/models": () =>
        json({
          data: [
            { id: "x/other", context_length: 8_000 },
            { id: "deepseek/v4", context_length: 163_840 },
          ],
        }),
    });
    expect(await lookUpContextWindow(OPENROUTER, "deepseek/v4", f)).toEqual({
      windowTokens: 163_840,
      ceilingTokens: 122_880,
      source: "openrouter",
    });
  });

  it("vLLM: max_model_len in /v1/models, asked with the endpoint's key", async () => {
    const f = routes({
      "https://vllm.example.com/v1/models": () =>
        json({ data: [{ id: "q", max_model_len: 32_768 }] }),
    });
    expect(await lookUpContextWindow(VLLM, "q", f)).toMatchObject({
      windowTokens: 32_768,
      source: "models-list",
    });
    expect((f.mock.calls[0][1] as RequestInit).headers).toEqual({
      Authorization: "Bearer t",
    });
  });

  it("Ollama on this computer: /api/show when /v1/models gives no size", async () => {
    const f = routes({
      "http://localhost:11434/v1/models": () =>
        json({ data: [{ id: "qwen3:14b", owned_by: "library" }] }),
      "http://localhost:11434/api/show": (init) => {
        expect(JSON.parse(init!.body as string)).toEqual({
          model: "qwen3:14b",
        });
        return json({ parameters: "num_ctx 8192" });
      },
    });
    expect(await lookUpContextWindow(OLLAMA, "qwen3:14b", f)).toEqual({
      windowTokens: 8_192,
      ceilingTokens: 6_144,
      source: "ollama",
    });
  });

  it("the desktop app's ChatGPT plan: the gateway's size for the model it runs", async () => {
    const f = routes({
      "http://127.0.0.1:4202/llm/v1/active": () =>
        json({
          model: "gpt-6.1-sol",
          locality: "hosted",
          contextTokens: 400_000,
        }),
    });
    expect(await lookUpContextWindow(CHATGPT, "gpt-6.1-sol", f)).toEqual({
      windowTokens: 400_000,
      ceilingTokens: CONTEXT_CEILING_MAX_TOKENS,
      source: "gateway",
    });
  });

  it("the ChatGPT plan when the gateway knows no size: OpenAI's known windows", async () => {
    const f = routes({
      "http://127.0.0.1:4202/llm/v1/active": () =>
        json({
          model: "gpt-5.2-chat",
          locality: "hosted",
          contextTokens: null,
        }),
      "http://127.0.0.1:4202/llm/v1/models": () =>
        json({
          object: "list",
          data: [{ id: "gpt-5.2-chat", object: "model", owned_by: "openai" }],
        }),
    });
    expect(await lookUpContextWindow(CHATGPT, "gpt-5.2-chat", f)).toEqual({
      windowTokens: 128_000,
      ceilingTokens: 96_000,
      source: "known-table",
    });
  });

  it("ignores a gateway size for a different model than the chat's", async () => {
    const f = routes({
      "http://127.0.0.1:4202/llm/v1/active": () =>
        json({ model: "local-20b", contextTokens: 8_192 }),
    });
    expect(await lookUpContextWindow(CHATGPT, "gpt-6.1-sol", f)).toMatchObject({
      source: "known-table",
      windowTokens: 1_050_000,
    });
  });

  it("an unknown model on a failing server: the default, never an error", async () => {
    const f = vi
      .fn()
      .mockRejectedValue(
        new TypeError("Failed to fetch"),
      ) as unknown as typeof fetch;
    expect(await lookUpContextWindow(VLLM, "mystery", f)).toEqual({
      windowTokens: null,
      ceilingTokens: DEFAULT_CONTEXT_CEILING_TOKENS,
      source: "default",
    });
  });
});

describe("contextLimitFor", () => {
  it("looks each endpoint and model up once", async () => {
    const f = routes({
      "https://openrouter.ai/api/v1/models": () =>
        json({
          data: [
            { id: "a", context_length: 40_000 },
            { id: "b", context_length: 80_000 },
          ],
        }),
    });
    const log = vi.fn();
    expect(
      (await contextLimitFor(OPENROUTER, "a", { fetchImpl: f, log }))
        .windowTokens,
    ).toBe(40_000);
    expect(
      (await contextLimitFor(OPENROUTER, "a", { fetchImpl: f, log }))
        .windowTokens,
    ).toBe(40_000);
    expect(
      (await contextLimitFor(OPENROUTER, "b", { fetchImpl: f, log }))
        .windowTokens,
    ).toBe(80_000);
    // One catalog read for both models, one log line per model.
    expect(f).toHaveBeenCalledTimes(1);
    expect(log.mock.calls.map((c) => c[0] as string)).toEqual([
      "[chat] context for a on OpenRouter: 40000 tokens (openrouter) → limit 30000",
      "[chat] context for b on OpenRouter: 80000 tokens (openrouter) → limit 60000",
    ]);
  });

  it("answers with the default when the lookup is slow, and keeps the result for next time", async () => {
    let answer!: (r: Response) => void;
    const f = vi.fn(
      () => new Promise<Response>((r) => (answer = r)),
    ) as unknown as typeof fetch;
    const first = await contextLimitFor(VLLM, "q", {
      fetchImpl: f,
      waitMs: 10,
      log: () => {},
    });
    expect(first).toEqual({
      windowTokens: null,
      ceilingTokens: DEFAULT_CONTEXT_CEILING_TOKENS,
      source: "default",
    });
    answer(json({ data: [{ id: "q", max_model_len: 16_384 }] }));
    expect(
      await contextLimitFor(VLLM, "q", {
        fetchImpl: f,
        waitMs: 10,
        log: () => {},
      }),
    ).toMatchObject({ windowTokens: 16_384, ceilingTokens: 12_288 });
  });
});
