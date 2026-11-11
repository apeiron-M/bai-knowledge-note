import "../../../shared/test/browser-globals.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ProviderError,
  STALLED_STATUS,
  streamChat,
} from "./completions-client.js";
import { endpointFor } from "./provider.js";

const OR = endpointFor({ kind: "openrouter", key: "k" })!;
const enc = new TextEncoder();
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** A server that answers, then sends only keep-alive comments and never finishes. */
function keepAliveForever() {
  globalThis.fetch = vi.fn((_url: string, init: RequestInit) =>
    Promise.resolve({
      ok: true,
      status: 200,
      body: new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(enc.encode(": OPENROUTER PROCESSING\n\n"));
          const t = setInterval(
            () => c.enqueue(enc.encode(": OPENROUTER PROCESSING\n\n")),
            5,
          );
          init.signal?.addEventListener("abort", () => {
            clearInterval(t);
            c.error(new DOMException("Aborted", "AbortError"));
          });
        },
      }),
    }),
  ) as unknown as typeof fetch;
}

describe("a reply that stalls", () => {
  it("gives up when nothing but keep-alives arrive, as a request timeout", async () => {
    keepAliveForever();
    const err = await streamChat({
      endpoint: OR,
      model: "liquid/lfm",
      messages: [],
      idleTimeoutMs: 40,
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProviderError);
    expect((err as ProviderError).status).toBe(STALLED_STATUS);
    expect((err as ProviderError).providerMessage).toMatch(
      /^liquid\/lfm stopped responding \(no reply for /,
    );
  });

  it("gives up when the server never answers at all", async () => {
    globalThis.fetch = vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) =>
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError")),
          ),
        ),
    ) as unknown as typeof fetch;
    const err = await streamChat({
      endpoint: OR,
      model: "m",
      messages: [],
      idleTimeoutMs: 1000,
      totalTimeoutMs: 30,
    }).catch((e: unknown) => e);
    expect((err as ProviderError).status).toBe(STALLED_STATUS);
  });

  it("keeps waiting while text keeps arriving", async () => {
    globalThis.fetch = vi.fn((_url: string, init: RequestInit) =>
      Promise.resolve({
        ok: true,
        status: 200,
        body: new ReadableStream<Uint8Array>({
          async start(c) {
            for (const word of ["slow ", "but ", "steady"]) {
              await new Promise((r) => setTimeout(r, 25));
              if (init.signal?.aborted) return;
              c.enqueue(
                enc.encode(
                  `data: ${JSON.stringify({ choices: [{ delta: { content: word } }] })}\n\n`,
                ),
              );
            }
            c.close();
          },
        }),
      }),
    ) as unknown as typeof fetch;
    const r = await streamChat({
      endpoint: OR,
      model: "m",
      messages: [],
      idleTimeoutMs: 50,
    });
    expect(r.text).toBe("slow but steady");
  });

  it("reports the person's own stop as a stop, not a timeout", async () => {
    keepAliveForever();
    const ctrl = new AbortController();
    setTimeout(() => ctrl.abort(), 10);
    const err = await streamChat({
      endpoint: OR,
      model: "m",
      messages: [],
      signal: ctrl.signal,
      idleTimeoutMs: 5000,
    }).catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(ProviderError);
    expect((err as DOMException).name).toBe("AbortError");
  });
});
