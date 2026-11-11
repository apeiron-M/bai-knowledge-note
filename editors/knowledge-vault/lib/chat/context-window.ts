/**
 * How much of a conversation the selected model can take — looked up from
 * the provider, so a local 32k model is not sent what a 1M-token one could
 * read, and a large one is not held to a small guess.
 *
 * Where the size comes from, first answer wins:
 *  1. The desktop app's gateway (`host` provider, including the ChatGPT
 *     plan): `GET {gateway}/active` → `contextTokens`, which the app reads
 *     from the local model server or from its own model catalog.
 *  2. OpenRouter: `/api/v1/models` → `top_provider.context_length`, else
 *     `context_length`.
 *  3. Any OpenAI-compatible `/models` listing that says: `max_model_len`
 *     (vLLM), `context_length` (LM Studio, many gateways), `context_window`,
 *     `max_context_length`, or llama.cpp's `meta.n_ctx`/`n_ctx_train`.
 *  4. Ollama, on this computer only: `POST /api/show` → the model's
 *     `num_ctx` parameter when set (what it really runs with), else
 *     `model_info.<arch>.context_length`. Ollama runs a model without
 *     `num_ctx` at its server default, which can be smaller than that.
 *  5. `KNOWN_CONTEXT_WINDOWS`: OpenAI's models by name, for the ChatGPT plan
 *     and api.openai.com, whose `/models` lists no sizes.
 *  6. Nothing known: `DEFAULT_CONTEXT_CEILING_TOKENS`, the old fixed limit.
 *
 * A lookup never blocks the chat: each request has a short timeout, every
 * failure means "unknown", and `contextLimitFor` with `waitMs` answers with
 * the default when the lookup is slow (the result is still cached for the
 * next answer). Results are cached per endpoint and model for the session.
 */
import { isLocalEndpoint, type ChatEndpoint } from "./provider.js";

/** The limit when the model's window is unknown: the chat's old fixed ceiling. */
export const DEFAULT_CONTEXT_CEILING_TOKENS = 96_000;
/**
 * The share of the window a request may fill. The rest is room for the reply
 * and for the estimate's error (tokens are estimated at 3.5 characters each);
 * the tool definitions and system prompt are inside the estimate already.
 */
export const CONTEXT_SAFETY_RATIO = 0.75;
/**
 * The most any one request may carry, however large the window: past this an
 * answer is slow and expensive everywhere. Raise it to let 1M-token models
 * read more per answer.
 */
export const CONTEXT_CEILING_MAX_TOKENS = 200_000;
/** How long one lookup request may take. */
export const LOOKUP_TIMEOUT_MS = 3_000;
/** How long a failed or empty lookup is remembered before it is tried again. */
export const UNKNOWN_RETRY_MS = 5 * 60_000;

/**
 * OpenAI's context windows by model name, from OpenRouter's catalog as the
 * desktop app snapshots it (knowledge-vault-app, model-knowledge.data.ts,
 * 2026-11-05). These are API windows; the ChatGPT plan may allow less, which
 * `CONTEXT_CEILING_MAX_TOKENS` keeps well clear of. First match wins, so the
 * specific names come before their family.
 */
export const KNOWN_CONTEXT_WINDOWS: readonly (readonly [RegExp, number])[] = [
  [/^gpt-6/, 1_050_000],
  [/^gpt-5\.4-(?:mini|nano)\b/, 400_000],
  [/^gpt-5\.4-image/, 272_000],
  [/^gpt-5\.[4-9]/, 1_050_000],
  [/^gpt-5\.2-chat\b/, 128_000],
  [/^gpt-5/, 400_000],
  [/^gpt-chat-latest\b/, 400_000],
  [/^gpt-4\.1/, 1_047_576],
  [/^gpt-4o/, 128_000],
  [/^gpt-oss-/, 131_072],
  [/^o[34](?:-|$)/, 200_000],
];

export type ContextSource =
  | "gateway"
  | "openrouter"
  | "models-list"
  | "ollama"
  | "known-table"
  | "default";

export interface ContextLimit {
  /** The model's window in tokens; null when unknown. */
  windowTokens: number | null;
  /** The most one request may carry: the effective ceiling the chat uses. */
  ceilingTokens: number;
  source: ContextSource;
}

/** The ceiling for a window of `windowTokens`; the default when unknown. */
export function ceilingFor(windowTokens: number | null): number {
  if (windowTokens === null || !(windowTokens > 0))
    return DEFAULT_CONTEXT_CEILING_TOKENS;
  return Math.min(
    CONTEXT_CEILING_MAX_TOKENS,
    Math.floor(windowTokens * CONTEXT_SAFETY_RATIO),
  );
}

const limit = (
  windowTokens: number | null,
  source: ContextSource,
): ContextLimit => ({
  windowTokens,
  ceilingTokens: ceilingFor(windowTokens),
  source,
});

/** A model id as the table reads it: no "openai/" route prefix, lower case. */
export function knownContextWindow(model: string): number | null {
  const id = model
    .trim()
    .toLowerCase()
    .replace(/^openai\//, "");
  for (const [re, n] of KNOWN_CONTEXT_WINDOWS) if (re.test(id)) return n;
  return null;
}

const positive = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : null;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json =>
  !!v && typeof v === "object" && !Array.isArray(v);

/** The window a `/models` entry states, in whichever field its server uses. */
export function windowOfListing(entry: unknown): number | null {
  if (!isObject(entry)) return null;
  const top = isObject(entry.top_provider)
    ? positive(entry.top_provider.context_length)
    : null;
  const meta = isObject(entry.meta) ? entry.meta : {};
  return (
    top ??
    positive(entry.context_length) ??
    positive(entry.max_model_len) ??
    positive(entry.context_window) ??
    positive(entry.max_context_length) ??
    positive(meta.n_ctx) ??
    positive(meta.n_ctx_train)
  );
}

/** The window Ollama's `/api/show` states: `num_ctx` first, then the model's own. */
export function windowOfOllamaShow(body: unknown): number | null {
  if (!isObject(body)) return null;
  if (typeof body.parameters === "string") {
    const m = /(?:^|\n)\s*num_ctx\s+(\d+)/.exec(body.parameters);
    if (m) return positive(Number(m[1]));
  }
  if (isObject(body.model_info)) {
    for (const [k, v] of Object.entries(body.model_info))
      if (k.endsWith(".context_length") && positive(v)) return positive(v);
  }
  return null;
}

async function getJson(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<unknown> {
  const res = await fetchImpl(url, {
    ...init,
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

/** One listing per `/models` URL: OpenRouter's is a few hundred models, read once. */
const listings = new Map<string, Promise<unknown[]>>();

function listing(
  endpoint: ChatEndpoint,
  fetchImpl: typeof fetch,
): Promise<unknown[]> {
  let p = listings.get(endpoint.modelsUrl);
  if (!p) {
    p = getJson(endpoint.modelsUrl, { headers: endpoint.headers }, fetchImpl)
      .then((json) =>
        isObject(json) && Array.isArray(json.data)
          ? (json.data as unknown[])
          : isObject(json) && Array.isArray(json.models)
            ? (json.models as unknown[])
            : [],
      )
      .catch(() => []);
    listings.set(endpoint.modelsUrl, p);
    // An empty or failed listing is asked again later, not trusted for the session.
    void p.then((l) => {
      if (l.length === 0)
        setTimeout(() => listings.delete(endpoint.modelsUrl), UNKNOWN_RETRY_MS);
    });
  }
  return p;
}

const idOf = (entry: unknown): string | null =>
  isObject(entry)
    ? typeof entry.id === "string"
      ? entry.id
      : typeof entry.model === "string"
        ? entry.model
        : typeof entry.name === "string"
          ? entry.name
          : null
    : null;

/** Look the window up, in the order the module comment gives. Never throws. */
export async function lookUpContextWindow(
  endpoint: ChatEndpoint,
  model: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ContextLimit> {
  const wanted = model.trim().toLowerCase();
  const attempt = async <T>(f: () => Promise<T>): Promise<T | null> => {
    try {
      return await f();
    } catch {
      return null;
    }
  };

  if (endpoint.gatewayActiveUrl) {
    const active = await attempt(() =>
      getJson(
        endpoint.gatewayActiveUrl!,
        { headers: endpoint.headers },
        fetchImpl,
      ),
    );
    // Only when the gateway is talking about this model: it reports the one set up in the app.
    if (
      isObject(active) &&
      (typeof active.model !== "string" ||
        active.model.trim().toLowerCase() === wanted)
    ) {
      const n = positive(active.contextTokens);
      if (n) return limit(n, "gateway");
    }
  }

  const entries = (await attempt(() => listing(endpoint, fetchImpl))) ?? [];
  const entry = entries.find((e) => idOf(e)?.toLowerCase() === wanted);
  const listed = windowOfListing(entry);
  if (listed)
    return limit(listed, endpoint.openRouter ? "openrouter" : "models-list");

  if (!endpoint.openRouter && isLocalEndpoint(endpoint.completionsUrl)) {
    const origin = new URL(endpoint.completionsUrl).origin;
    const show = await attempt(() =>
      getJson(
        `${origin}/api/show`,
        {
          method: "POST",
          headers: { ...endpoint.headers, "Content-Type": "application/json" },
          body: JSON.stringify({ model }),
        },
        fetchImpl,
      ),
    );
    const n = windowOfOllamaShow(show);
    if (n) return limit(n, "ollama");
  }

  const known = knownContextWindow(model);
  if (known) return limit(known, "known-table");
  return limit(null, "default");
}

const cache = new Map<string, { at: number; value: Promise<ContextLimit> }>();
const keyOf = (endpoint: ChatEndpoint, model: string) =>
  `${endpoint.completionsUrl}#${model}`;

/**
 * The context limit for this endpoint and model, cached. With `waitMs`, the
 * answer comes within that time: the default when the lookup is still
 * running, so a slow provider never holds up a question.
 */
export async function contextLimitFor(
  endpoint: ChatEndpoint,
  model: string,
  opts: {
    waitMs?: number;
    fetchImpl?: typeof fetch;
    now?: () => number;
    log?: (line: string) => void;
  } = {},
): Promise<ContextLimit> {
  const now = opts.now ?? Date.now;
  const key = keyOf(endpoint, model);
  let hit = cache.get(key);
  if (hit) {
    const settled = await Promise.race([hit.value, Promise.resolve(null)]);
    if (settled?.source === "default" && now() - hit.at > UNKNOWN_RETRY_MS)
      hit = undefined;
  }
  if (!hit) {
    const value = lookUpContextWindow(endpoint, model, opts.fetchImpl).then(
      (r) => {
        (opts.log ?? ((line: string) => console.debug(line)))(
          `[chat] context for ${model} on ${endpoint.label}: ${r.windowTokens ?? "unknown"} tokens (${r.source}) → limit ${r.ceilingTokens}`,
        );
        return r;
      },
    );
    hit = { at: now(), value };
    cache.set(key, hit);
  }
  if (opts.waitMs === undefined) return hit.value;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const fallback = new Promise<ContextLimit>((resolve) => {
    timer = setTimeout(() => resolve(limit(null, "default")), opts.waitMs);
  });
  try {
    return await Promise.race([hit.value, fallback]);
  } finally {
    clearTimeout(timer);
  }
}

/** Forget every looked-up size (tests; a changed server). */
export function clearContextLimits(): void {
  cache.clear();
  listings.clear();
}
