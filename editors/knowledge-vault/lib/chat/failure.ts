/**
 * Turn a failed request into something the UI can act on.
 *
 * On OpenRouter the distinction that matters most is between two 429s that
 * look alike:
 *
 *  - **The account's free-request quota is spent** (20/min, 50/day — 1,000/day
 *    once $10 of credits has ever been bought). This applies across *every*
 *    free model on the key, and failed attempts count against it. Trying
 *    another free model here does not help; it burns tomorrow's quota. So
 *    this kind must never trigger a retry or a model switch.
 *
 *  - **One model's provider is throttling** — OpenRouter wraps these as
 *    "Provider returned error" with the provider named in `metadata`. Another
 *    model will answer fine.
 *
 * On any other endpoint the failures that matter are simpler: the key was
 * refused (401/403), the model is not there (404 — Ollama says so when a
 * model was never pulled), or the server could not be reached at all — which
 * in a browser is almost always CORS, so the message says how to allow the
 * origin.
 *
 * Nothing here retries. The only automation downstream is skipping an
 * unavailable OpenRouter model when choosing the *next* turn's default.
 */
import { isPlain, plainError } from "../../../shared/plain-error.js";
import { ProviderError } from "./completions-client.js";
import { isLocalEndpoint } from "./provider.js";

export type FailureKind =
  | "credits"
  | "free-quota"
  | "model-unavailable"
  | "auth"
  | "unreachable"
  /** The service failed for a moment — slow, overloaded, a gateway timeout — and the chat already asked again. */
  | "busy"
  | "aborted"
  | "other";

export interface Failure {
  kind: FailureKind;
  /** What the person reads first; what they can do follows from the kind. */
  message: string;
}

/**
 * The first sentence of a failure. A provider's own sentence stays when it was
 * written for people ("OpenRouter says the account is out of credit."): only
 * they know the account. Everything else is said in ours, and the cause goes
 * to the console.
 */
const said = (err: unknown, message: string, fallback = "We couldn't get an answer."): string => {
  console.error("Couldn't get an answer:", err);
  return isPlain(message) ? message : fallback;
};

function providerNamed(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as {
      error?: { metadata?: { provider_name?: unknown } };
    };
    return typeof parsed.error?.metadata?.provider_name === "string";
  } catch {
    return false;
  }
}

/**
 * Statuses of a service failing for a moment — the ones the chat itself asks
 * again on (see `isTransientFailure` in use-chat.ts). Not 503: the app's
 * gateway already asked again twice, so a 503 that reaches the chat means the
 * model cannot be served, and its settings are the place to look.
 */
const TRANSIENT = new Set([408, 502, 504, 520, 521, 522, 523, 524, 529]);

/** The endpoint facts the classifier needs when the request never got a response. */
export type EndpointHint = { label: string; completionsUrl?: string } | null;

function isNetworkError(err: unknown): boolean {
  return (
    err instanceof TypeError ||
    (err instanceof Error && /NetworkError|Failed to fetch|Load failed/i.test(err.message))
  );
}

export function classifyFailure(err: unknown, endpoint: EndpointHint = null): Failure {
  if (err instanceof DOMException && err.name === "AbortError") {
    return { kind: "aborted", message: "Stopped." };
  }

  if (err instanceof ProviderError) {
    const theirs = err.providerMessage;
    const message = said(err, theirs);

    if (err.status === 401 || err.status === 403) {
      return {
        kind: "auth",
        message: isPlain(theirs) ? theirs : `${endpoint?.label ?? "The AI"} didn't accept the key.`,
      };
    }

    if (err.status === 402) {
      return {
        kind: "credits",
        message: isPlain(theirs) ? theirs : "There isn't enough credit for this answer.",
      };
    }

    if (err.status === 429) {
      if (!err.openRouter) return { kind: "model-unavailable", message };
      // An upstream provider named in the body is that model's limit, not
      // the account's. Anything else at 429 is treated as the account quota:
      // the safe default, because retrying against a spent quota is the one
      // outcome that makes things worse.
      return providerNamed(err.raw)
        ? { kind: "model-unavailable", message }
        : { kind: "free-quota", message };
    }

    // A gateway timeout or an overloaded server is the service's moment, not
    // the model's absence. On OpenRouter it stays "unavailable": there a 5xx
    // names one model's provider, and the next turn moves to another model.
    if (!err.openRouter && TRANSIENT.has(err.status)) {
      return { kind: "busy", message };
    }

    if (err.status >= 500 || err.status === 404 || /no endpoints/i.test(theirs)) {
      return { kind: "model-unavailable", message };
    }

    return {
      kind: "other",
      message: isPlain(theirs) ? theirs : "We couldn't get an answer. Please try again.",
    };
  }

  if (isNetworkError(err)) {
    console.error("Couldn't get an answer:", err);
    const label = endpoint?.label ?? "the AI";
    const origin = typeof location === "undefined" ? "this app" : location.origin;
    const local = endpoint?.completionsUrl ? isLocalEndpoint(endpoint.completionsUrl) : false;
    return {
      kind: "unreachable",
      message: local
        ? `We couldn't reach your AI (${label}). Is it running, and does it let this page in? Ollama: start it with OLLAMA_ORIGINS="${origin}". LM Studio: turn on CORS in its settings.`
        : `We couldn't reach ${label}. Check your connection and try again. If the AI is your own, check its address and that it lets ${origin} in.`,
    };
  }

  return { kind: "other", message: plainError(err, "get an answer") };
}
