import { useEffect, useState } from "react";
import { DEFAULT_MAX_UPLOAD_BYTES } from "../lib/intake-model.js";
import { createVaultApi, VaultApiFailure } from "../lib/vault-api.js";

export type ConvertHealth = {
  configured: boolean;
  ok: boolean;
  ready: boolean;
  backend: string | null;
  formats: string[];
  missing: string[];
  /** Reported by the service: what this machine can do about a scan. */
  ocrEngine?: "tesseract" | "docling" | null;
  autoOcrBudgetSeconds?: number;
  capabilities?: Record<string, unknown>;
  /** This vault's cap for one upload (a vault on this computer allows more); absent from older servers. */
  maxUploadBytes?: number;
  /**
   * How many conversions may run at once, per lane: `models` for the formats
   * in `modelExtensions`, `other` beside it. Absent from an older service,
   * which runs one conversion in total.
   */
  slots?: {
    models: number;
    other: number;
    busyModels: number;
    busyOther: number;
  };
  /** Lower-case extensions, no dot, that convert in the models lane. */
  modelExtensions?: string[];
};

/**
 * Why this vault cannot take files, once the health check has answered.
 *
 * - `signed-out`: the Switchboard refused an anonymous caller (401). Its REST
 *   routes need a verified bearer unless it declares `KNOWLEDGE_VAULT_OPEN_MODE`,
 *   so Paste text (`POST sources`) is refused too.
 * - `unconfigured`: no conversion service is configured (`CONVERT_SERVICE_URL`).
 * - `converter-down`: one is configured, and it did not answer.
 * - `no-answer`: the Switchboard itself could not be asked.
 *
 * These need different fixes. Reporting all four as "not configured" sent
 * people to set a URL that was already set.
 */
export type ConvertProblem =
  | "signed-out"
  | "unconfigured"
  | "converter-down"
  | "no-answer";

/** `null` when files can be taken. `failure` is what the health request threw, when it threw. */
export function convertProblem(
  health: ConvertHealth | null,
  failure: unknown,
): ConvertProblem | null {
  if (health) {
    if (health.configured !== true) return "unconfigured";
    return health.ok ? null : "converter-down";
  }
  if (failure instanceof VaultApiFailure && failure.status === 401) {
    return "signed-out";
  }
  return "no-answer";
}

/** One stable empty list, so a consumer's effect does not re-run on every render. */
const NO_EXTENSIONS: readonly string[] = [];

/**
 * Retry delays while a converter may still be starting up (ms):
 * 3s, 6s, 12s, 24s, 30s×6 ≈ 3.7 minutes across 10 attempts instead of
 * hammering Switchboard 40 times at a flat 3s cadence on every remount.
 */
const RETRY_BASE_MS = 3_000;
const RETRY_MAX_MS = 30_000;
const MAX_RETRY_ATTEMPTS = 10;
/** How long a converter that answered is taken to be ready. */
const READY_FOR_MS = 5 * 60_000;

export type ConvertHealthSnapshot = {
  health: ConvertHealth | null;
  failure: unknown;
  settled: boolean;
  checking: boolean;
};

type HealthFetcher = () => Promise<ConvertHealth>;

/**
 * Shared health-check poller so multiple consumers and remounts reuse one
 * in-flight/cached result, pause retries while the tab is hidden, back off
 * exponentially, and stop retrying immediately on 401 (signed-out).
 */
export function createConvertHealthPoller(fetchHealth: HealthFetcher) {
  let state: ConvertHealthSnapshot = {
    health: null,
    failure: null,
    settled: false,
    checking: true,
  };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let visibilityCleanup: (() => void) | null = null;
  let inFlight = false;
  let started = false;
  let attempts = 0;
  let settledAt = 0;

  const emit = () => {
    settledAt = Date.now();
    for (const l of [...listeners]) l();
  };

  const isHidden = () =>
    typeof document !== "undefined" && document.visibilityState !== "visible";

  const clearScheduled = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    visibilityCleanup?.();
    visibilityCleanup = null;
  };

  const scheduleNext = () => {
    clearScheduled();
    if (listeners.size === 0 || !state.checking) return;
    if (isHidden() && typeof document !== "undefined") {
      const onVis = () => {
        if (document.visibilityState !== "visible") return;
        visibilityCleanup?.();
        visibilityCleanup = null;
        void probe();
      };
      document.addEventListener("visibilitychange", onVis);
      visibilityCleanup = () =>
        document.removeEventListener("visibilitychange", onVis);
      return;
    }
    const delay = Math.min(
      RETRY_MAX_MS,
      RETRY_BASE_MS * 2 ** Math.max(0, attempts - 1),
    );
    timer = setTimeout(() => {
      timer = undefined;
      void probe();
    }, delay);
  };

  const probe = async () => {
    if (inFlight || listeners.size === 0) return;
    inFlight = true;
    try {
      const result = await fetchHealth();
      attempts += 1;
      const ready = result?.configured === true && result.ok;
      const keepAsking = !ready && attempts < MAX_RETRY_ATTEMPTS;
      state = {
        health: result,
        failure: null,
        settled: true,
        checking: keepAsking,
      };
      emit();
      if (keepAsking) scheduleNext();
    } catch (error) {
      attempts += 1;
      // An unauthenticated 401 won't resolve on its own without a sign-in;
      // stop polling so signed-out tabs don't spam 401s.
      const signedOut =
        error instanceof VaultApiFailure && error.status === 401;
      const keepAsking = !signedOut && attempts < MAX_RETRY_ATTEMPTS;
      state = {
        health: null,
        failure: error,
        settled: true,
        checking: keepAsking,
      };
      emit();
      if (keepAsking) scheduleNext();
    } finally {
      inFlight = false;
    }
  };

  return {
    getSnapshot: (): ConvertHealthSnapshot => state,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      // Start once on first subscriber; ask again on a new mount when the last
      // answer was no good one (signed out then, a converter still being
      // installed), or is old.
      const isDone = state.settled && !state.checking;
      const isReady = state.health?.configured === true && state.health.ok;
      const askAgain =
        isDone && (!isReady || Date.now() - settledAt > READY_FOR_MS);
      if (!started || askAgain) {
        started = true;
        attempts = 0;
        if (askAgain && !isReady) {
          state = { ...state, checking: true };
        }
        void probe();
      } else if (state.checking && !inFlight && timer === undefined) {
        scheduleNext();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) clearScheduled();
      };
    },
    reset(): void {
      clearScheduled();
      listeners.clear();
      inFlight = false;
      started = false;
      attempts = 0;
      state = { health: null, failure: null, settled: false, checking: true };
    },
  };
}

let sharedPoller: ReturnType<typeof createConvertHealthPoller> | null = null;
function getSharedPoller() {
  if (!sharedPoller) {
    sharedPoller = createConvertHealthPoller(() =>
      createVaultApi().get<ConvertHealth>("/convert/health"),
    );
  }
  return sharedPoller;
}

/** Test seam: drop shared convert-health state. */
export function resetConvertHealthCache(): void {
  sharedPoller?.reset();
  sharedPoller = null;
}

/**
 * What the conversion service can do, shared across mounts.
 *
 * The formats drive the picker's `accept` — a hard-coded list would drift from
 * what the service actually reads, and an unconfigured vault should not offer a
 * picker that fails. `GET convert/health` deliberately answers 200 with
 * `configured: false` rather than 503, so the vault is never reported broken.
 */
export function useConvertHealth() {
  const poller = getSharedPoller();
  const [snap, setSnap] = useState<ConvertHealthSnapshot>(() =>
    poller.getSnapshot(),
  );

  useEffect(() => {
    const sync = () => setSnap(poller.getSnapshot());
    sync();
    return poller.subscribe(sync);
  }, [poller]);

  const { health, failure, settled, checking } = snap;

  return {
    settled,
    /** Still asking again: the converter may yet become ready. */
    checking,
    /** A backend is configured and answered. */
    configured: health?.configured === true && health.ok,
    /** Why files can't be taken; `null` while still asking, or when they can. */
    problem: settled ? convertProblem(health, failure) : null,
    /** Its models are present, so PDFs and images convert too. */
    ready: health?.ready === true,
    formats: health?.formats ?? [],
    missing: health?.missing ?? [],
    /** The largest file this vault converts. */
    maxUploadBytes: health?.maxUploadBytes ?? DEFAULT_MAX_UPLOAD_BYTES,
    /**
     * `tesseract`: scans read fast. `docling`: scans read slowly (offered above
     * the budget). `null`: a scan cannot be read here; the landing says what
     * to install.
     */
    ocrEngine: health?.ocrEngine ?? null,
    autoOcrBudgetSeconds: health?.autoOcrBudgetSeconds ?? 60,
    /** The service's lanes; undefined from an older service — the intake then sends one file at a time. */
    slots: health?.slots,
    /** The extensions that convert in the models lane. */
    modelExtensions: health?.modelExtensions ?? NO_EXTENSIONS,
  };
}
