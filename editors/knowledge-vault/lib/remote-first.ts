/**
 * Remote-first mode: route the vault's document reads and writes to the
 * Switchboard instead of the browser replica.
 *
 * ## Why
 *
 * Connect's default worker reactor replicates every document in the
 * drive into PGlite-on-IndexedDB. For this vault (1,500+ docs, ~26k
 * operations) that replica serialises past Chrome's hard 127 MiB
 * per-IndexedDB-value limit, so persistence fails forever, sync never
 * converges, and the UI drowns in `Document not found` retries. The
 * app's list/search/graph views already read from the server-side
 * subgraph — the replica's only remaining jobs were per-document editor
 * reads and dispatches, which this module reroutes.
 *
 * ## How
 *
 * Two swaps, both using upstream-supported globals, both reversible on
 * unmount so other drives in the same Connect session are untouched:
 *
 * 1. **Reads** — `setDocumentCache(new VaultDocumentCache(...))`.
 *    Every `useDocument`-based hook (all ten document editors included)
 *    then fetches document state from the Switchboard. The cache
 *    refetches whenever a `MutateDocument` window event announces a
 *    change, and follows Connect's own change events, which carry what
 *    was written elsewhere to every drive that still syncs.
 *
 *    That cache also implements `IOperationCache`, which is what serves
 *    Connect's toolbar revision-history panel. It is not optional: the
 *    toolbar reads history through `useDocumentOperations`, which probes
 *    the installed cache for the operations methods and, finding none,
 *    serves a frozen empty list with no error — an empty History panel
 *    with nothing to debug. See the interface block on the class.
 *
 * 2. **Writes** — `setReactorClient(hybrid)`, where `hybrid` delegates
 *    everything to the original worker client EXCEPT `get`, `execute`,
 *    `getOperations` and `deleteDocument`, which it routes to a
 *    `GraphQLReactorClient` for every document other than the drive
 *    itself. `queueActions` — the single funnel all editor dispatches go
 *    through — resolves `window.ph.reactorClient` at dispatch time, so
 *    this one swap redirects every editor's writes with no per-editor
 *    changes.
 *
 * The drive document deliberately stays on the worker client: the
 * companion sync-scoping in `use-remote-first.ts` filters the drive's
 * sync channel down to just the drive document, so the local tree stays
 * live (and instant) while the corpus never replicates.
 *
 * ## Documents the Switchboard does not hold
 *
 * `window.ph` has ONE client and ONE cache for every drive app in this
 * Connect, so both swaps leave whatever is not a vault's to Connect's own
 * client and cache (vault-place.ts): each app reads and writes its documents
 * itself. The swaps used to carry every app's documents to the Switchboard,
 * which broke what an app keeps elsewhere: Billing's private draft exists in
 * this browser and nowhere else.
 *
 * While a vault is on screen, a document no drive names is taken for the
 * vault's, unless `BrowserOnlyDocuments` finds it in the browser alone: a
 * document the Switchboard answers `not found` for and the browser holds is
 * read and written in the browser. Nothing else changes route.
 *
 * NOT a global mode switch: `GraphQLReactorClient` implements only the
 * document surface (`get`/`execute`/`create`/`deleteDocument`/
 * `getOperations`/`subscribe`) — the shell's drive management, package
 * loading and sync-status plumbing still need the worker client, which
 * is why this is a delegating hybrid rather than a wholesale
 * replacement.
 */
import {
  type GraphQLReactorClient,
  isGraphQLReactorClient,
  addPromiseState,
  isOperationCache,
  setDocumentCache,
  setReactorClient,
  IDLE_OPERATIONS_ENTRY,
} from "@powerhousedao/reactor-browser";
import { isDesktopHost } from "../../shared/host-config.js";
import { vaultClientFor } from "../../shared/vault-client.js";
import type {
  IDocumentCache,
  IOperationCache,
  IReactorBrowserClient,
  OperationsCacheEntry,
} from "@powerhousedao/reactor-browser";
import type { Operation, PHDocument } from "document-model";
import { announceDocumentMutation } from "./remote-reactor.js";
import { isAnotherApps, isVaultDriveRef, vaultOnScreen } from "./vault-place.js";

/**
 * The `window.ph` slots this module swaps. `getGlobal`'s key union lags
 * the runtime (these slots are written by `setReactorClient` /
 * `setDocumentCache` but missing from `PowerhouseGlobal`), so read them
 * through a local view of the ambient global instead.
 */
type PHSlots = {
  reactorClient?: IReactorBrowserClient;
  documentCache?: IDocumentCache;
};

function phSlots(): PHSlots {
  return ((window as unknown as { ph?: PHSlots }).ph ?? {});
}

type AnyClient = Record<string | symbol, unknown>;

export type RemoteFirstHandle = {
  /**
   * Whether `window.ph` still holds what this swap put there. Another app that
   * opens puts in a client of its own, and hands Connect's back when it closes.
   */
  inPlace: () => boolean;
  /** Restore the original client + cache (other drives unaffected). */
  restore: () => void;
  /** The GraphQL client used for remote document reads/writes. */
  remoteClient: GraphQLReactorClient;
};

let active: { driveId: string; handle: RemoteFirstHandle } | null = null;

/**
 * Silence one known-benign upstream crash: Connect's Sentry integration
 * bundles web-vitals, whose `reportAllChanges` reads `startTime` off a
 * performance entry that can legitimately be missing (hidden tabs,
 * automation, bfcache). It throws as an UNCAUGHT error on a timer —
 * outside any React boundary — and spams the console on every vault
 * session. Suppression is narrowly scoped to that exact signature;
 * everything else propagates untouched.
 */
let vitalsNoiseSuppressed = false;
function suppressSentryWebVitalsNoise(): void {
  if (vitalsNoiseSuppressed) return;
  vitalsNoiseSuppressed = true;
  window.addEventListener("error", (event) => {
    const message = event.message ?? "";
    const stack = (event.error as { stack?: string } | undefined)?.stack ?? "";
    if (
      message.includes("reading 'startTime'") &&
      stack.includes("reportAllChanges")
    ) {
      event.preventDefault();
    }
  });
}

/**
 * A concurrency-capped, server-backed document cache.
 *
 * Why not upstream's `GraphQLClientDocumentCache`:
 *
 *  1. Its fetcher issues ONE uncapped HTTP request per document id.
 *     Connect's generic drive explorer calls `useDocumentsInSelectedDrive`
 *     — all 1,540 ids at once — which exhausted the browser's request
 *     pool (`net::ERR_INSUFFICIENT_RESOURCES`) and took every other
 *     query down with it. This cache runs at most
 *     {@link FETCH_CONCURRENCY} requests in flight.
 *
 *  2. Its fetch transform (`phDocumentHeaderFromQuery`) omits
 *     `header.revision`, which Connect's editor wrapper reads unguarded
 *     (`document.header.revision.global`). This cache fetches through
 *     `GraphQLReactorClient.get`, whose transform populates the revision
 *     map from `revisionsList`.
 *
 * Contract-compatible with `IDocumentCache`: promises carry the
 * `status`/`value` bookkeeping React's `use()` relies on (via
 * `addPromiseState`), and `MutateDocument` window events invalidate and
 * refetch, notifying subscribers.
 */
const FETCH_CONCURRENCY = 8;

/** Retries per document read for transient transport failures. */
const FETCH_RETRIES = 3;

/**
 * Page size for the first page of a document's operation history. Connect's
 * editor wrapper asks for 500 when the revision-history panel opens; this is
 * only the floor used when a caller does not say.
 */
const OPERATIONS_PAGE_LIMIT = 100;

/** One page of a document scope's operation history, as the client returns it. */
export type OperationsPage = {
  results: readonly Operation[];
  nextCursor?: string;
};

/**
 * Fetches one page of operations for a document scope. Injected so the cache
 * stays testable without a GraphQL client.
 */
export type FetchOperationsPage = (
  documentId: string,
  scope: string,
  cursor: string,
  limit: number,
  signal: AbortSignal,
  /** Only operations from this revision on, when set. */
  sinceRevision?: number,
) => Promise<OperationsPage>;

/**
 * What the cache reads of Connect's change events. Structural on purpose: the
 * reactor's enum is not importable from the browser package.
 */
export type ConnectChangeEvent = {
  type: string;
  documents: ReadonlyArray<{ header: { id: string } }>;
  context?: { childId?: string };
};

/** In-flight request bookkeeping for one document scope. */
type OperationsRequest = {
  controller: AbortController;
  nextCursor: string | undefined;
  limit: number;
};

/**
 * Errors worth retrying: connection resets and timeouts from the
 * reactor's internal gateway hop (`/graphql` → `/graphql/r`), which
 * shows up under host memory pressure. A rejection like
 * "Document not found" is deterministic and must NOT be retried.
 */
function describeError(error: unknown): string {
  if (error == null) return "";
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  if (typeof error === "number" || typeof error === "boolean") {
    return String(error);
  }
  // Objects reaching here would stringify as "[object Object]", which
  // would silently defeat the pattern match below.
  try {
    return JSON.stringify(error) ?? "";
  } catch {
    return "";
  }
}

function isTransientFetchError(error: unknown): boolean {
  const message = describeError(error);
  return /ECONNRESET|ECONNREFUSED|ETIMEDOUT|socket hang up|network|Failed to fetch|INSUFFICIENT_RESOURCES|terminated/i.test(
    message,
  );
}

/** The Switchboard's answer for a document it does not hold. */
export function isDocumentNotFound(error: unknown): boolean {
  return /Document not found|NOT_FOUND/.test(describeError(error));
}

/**
 * Which documents live in this browser only: the Switchboard has no such
 * document, Connect's own reactor does. See the header.
 *
 * Reads ask the Switchboard first, as they always did, so a document it holds
 * costs nothing more. Only the id goes out. Before a write, or a read of the
 * history, of a document not placed yet, the browser is asked first: what it
 * does not hold can only be the Switchboard's, and what it does hold is looked
 * up on the Switchboard by id before any content is sent.
 */
export class BrowserOnlyDocuments {
  private browserOnly = new Set<string>();
  private onSwitchboard: Set<string>;

  constructor(
    private probe: {
      switchboard: (id: string) => Promise<unknown>;
      /** Absent on a host with no reactor of its own: nothing is browser-only. */
      browser?: (id: string) => Promise<unknown>;
    },
    /**
     * Documents that are the Switchboard's whatever it answers: the vault's
     * drive. The browser keeps a stub of it, which must never stand in.
     */
    private pinned: readonly string[] = [],
    /** Documents of other apps: Connect's own client has them, whoever holds them. */
    private isAnotherApps: (id: string) => boolean = () => false,
  ) {
    this.onSwitchboard = new Set(pinned);
  }

  /** Whether `id` stays with Connect's client: another app's, or known to live in this browser only. */
  has(id: string): boolean {
    if (this.pinned.includes(id)) return false;
    return this.isAnotherApps(id) || this.browserOnly.has(id);
  }

  /** Whether the Switchboard is known to hold `id`. */
  isOnSwitchboard(id: string): boolean {
    return this.onSwitchboard.has(id);
  }

  /** The Switchboard answered for `id`. */
  sawOnSwitchboard(id: string): void {
    this.browserOnly.delete(id);
    this.onSwitchboard.add(id);
  }

  /**
   * Reads `id` from the Switchboard; when it has no such document and the
   * browser does, from the browser. A failure of any other kind, and a
   * document neither side holds, is the Switchboard's error, as before.
   */
  async read<T>(
    id: string,
    fromSwitchboard: () => Promise<T>,
    fromBrowser: (() => Promise<T>) | undefined,
  ): Promise<T> {
    if (this.pinned.includes(id)) return fromSwitchboard();
    if (fromBrowser && this.isAnotherApps(id)) return fromBrowser();
    if (fromBrowser && this.browserOnly.has(id)) {
      try {
        return await fromBrowser();
      } catch {
        // Gone from the browser since (a draft that was published): ask again.
        this.browserOnly.delete(id);
      }
    }
    let value: T;
    try {
      value = await fromSwitchboard();
    } catch (error) {
      if (!fromBrowser || !isDocumentNotFound(error)) throw error;
      let local: T;
      try {
        local = await fromBrowser();
      } catch {
        throw error;
      }
      this.onSwitchboard.delete(id);
      this.browserOnly.add(id);
      return local;
    }
    this.sawOnSwitchboard(id);
    return value;
  }

  /**
   * Whether a write to `id` must stay in this browser. Rejects when the
   * browser holds the document and the Switchboard cannot be asked: sending
   * the write there on a guess could send a private document's content.
   */
  async holds(id: string): Promise<boolean> {
    if (this.has(id)) return true;
    const browser = this.probe.browser;
    if (!browser || this.onSwitchboard.has(id)) return false;
    try {
      await browser(id);
    } catch {
      return false;
    }
    await this.read(
      id,
      () => this.probe.switchboard(id),
      () => browser(id),
    ).catch((error: unknown) => {
      // Neither side holds it any more: the Switchboard's error is the answer.
      if (!isDocumentNotFound(error)) throw error;
    });
    return this.browserOnly.has(id);
  }
}

/** This browser's own documents, and Connect's cache that serves them. */
export type BrowserOnlyCache = {
  has(id: string): boolean;
  cache: IDocumentCache;
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Run an async read with backoff on transient transport failures
 * (connection resets from the reactor's internal gateway hop under
 * host load). Deterministic failures propagate immediately.
 */
export async function withTransientRetry<T>(
  task: () => Promise<T>,
  attempts = 3,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (!isTransientFetchError(error)) break;
      await delay(300 * (attempt + 1));
    }
  }
  throw lastError;
}

/**
 * A promise that is ALREADY fulfilled as far as React's `use()` is
 * concerned. `addPromiseState` marks a promise "pending" synchronously
 * and only flips to "fulfilled" in a `.then` microtask, so handing a
 * freshly-resolved promise to `use()` still suspends for one render —
 * which unmounts the subtree to the Suspense fallback. Stamping the
 * state up front makes a background revalidation invisible.
 */
function fulfilledPromiseState<T>(value: T): ReturnType<typeof addPromiseState<T>> {
  const promise = Promise.resolve(value) as Promise<T> & {
    status?: string;
    value?: T;
  };
  promise.status = "fulfilled";
  promise.value = value;
  return promise as ReturnType<typeof addPromiseState<T>>;
}

/**
 * Identity of a document *version*, used to decide whether a
 * revalidation actually changed anything. When it didn't, we skip the
 * cache swap and the notify entirely, so a poll on an idle document
 * costs zero renders.
 */
function versionKey(doc: PHDocument): string {
  const header = (doc as { header?: Record<string, unknown> }).header ?? {};
  return JSON.stringify([header.revision ?? null, header.lastModifiedAtUtcIso ?? null]);
}

/**
 * Whether a batch key (an `ids.join(",")`) names `id` as a member.
 *
 * Deliberately a split rather than `key.includes(id)`: document ids are
 * substrings of one another often enough that a substring test would drop
 * unrelated batches, and that failure would present as a mystery re-suspend.
 */
export function batchKeyContains(key: string, id: string): boolean {
  return key.split(",").includes(id);
}

export class VaultDocumentCache implements IDocumentCache, IOperationCache {
  private documents = new Map<string, ReturnType<typeof addPromiseState<PHDocument>>>();
  private listeners = new Map<string, Set<() => void>>();
  private queue: Array<() => void> = [];
  private inFlight = 0;
  /** Ids with a background revalidation already running. */
  private revalidating = new Set<string>();
  /** Ids asked for again while one ran: its answer may predate the change. */
  private askedAgain = new Set<string>();
  /** Ids changed elsewhere while nothing on screen showed them. See `changedElsewhere`. */
  private stale = new Set<string>();
  /**
   * Batch promises must be IDENTITY-STABLE across renders: `useDocuments`
   * passes them straight into React's `use()`, which treats a fresh
   * promise per render as "suspended by an uncached promise" and
   * replays forever. Keyed by the id list; reused while every per-id
   * promise is unchanged (mirrors upstream `GraphQLClientDocumentCache`).
   */
  private batchPromises = new Map<
    string,
    {
      parts: Array<Promise<PHDocument>>;
      promise: ReturnType<typeof addPromiseState<PHDocument[]>>;
    }
  >();

  /** Removes the window listeners this instance installed. */
  private detachListeners: (() => void) | null = null;

  /**
   * Operation history by document id, then scope. Entries are replaced,
   * never mutated, so `useSyncExternalStore` sees a stable snapshot.
   */
  private operationEntries = new Map<string, Map<string, OperationsCacheEntry>>();

  /** In-flight controller and next cursor, by document id then scope. */
  private operationRequests = new Map<string, Map<string, OperationsRequest>>();

  private operationListeners = new Map<string, Set<() => void>>();

  constructor(
    private fetchDocument: (id: string) => Promise<PHDocument>,
    private fetchOperations?: FetchOperationsPage,
    /** Documents served by Connect's own cache instead. See `BrowserOnlyDocuments`. */
    private browser?: BrowserOnlyCache,
  ) {
    const onMutated = (event: Event) => {
      const identifier = (event as CustomEvent<{ identifier?: string }>)
        .detail?.identifier;
      if (!identifier) return;
      // History is append-only, but the cheapest correct answer is to drop
      // it and let the panel re-read: a write is rare next to a render.
      this.invalidateOperations(identifier);
      if (this.documents.has(identifier)) {
        void this.get(identifier, true);
      }
    };
    window.addEventListener("MutateDocument", onMutated);
    window.addEventListener("MutateDocumentAsync", onMutated);
    const page = typeof document === "undefined" ? undefined : document;
    const onShown = () => this.readShownStale();
    page?.addEventListener("visibilitychange", onShown);
    this.detachListeners = () => {
      window.removeEventListener("MutateDocument", onMutated);
      window.removeEventListener("MutateDocumentAsync", onMutated);
      page?.removeEventListener("visibilitychange", onShown);
    };
  }

  /**
   * Follows Connect's own change events: what somebody else, a bot or another
   * tab wrote and Connect's sync brought into this browser.
   *
   * This cache serves every drive app in the tab (see the header), and Connect's
   * cache, which it stands in for, refetches on these events. Without them a
   * page of another app kept the state it had first read until a reload: only
   * writes made in this tab reached it.
   */
  followChanges(event: ConnectChangeEvent): void {
    if (event.type === "deleted") {
      const id = event.context?.childId;
      if (id) this.goneElsewhere(id);
    } else if (event.type === "updated" || event.type === "created") {
      for (const { header } of event.documents) this.changedElsewhere(header.id);
    }
  }

  /**
   * `id` changed on the Switchboard. A document on screen is read again at
   * once, in the background; any other is only marked, and read when something
   * shows it, so a busy drive costs nothing while nobody looks at it.
   */
  private changedElsewhere(id: string): void {
    // Connect's cache serves it, and follows the same events itself.
    if (this.browser?.has(id)) return;
    this.refreshOperations(id);
    const current = this.documents.get(id);
    if (!current) return;
    if (current.status === "rejected") {
      // It could not be read before, and now there is something to read.
      this.documents.delete(id);
      this.dropBatchesContaining(id);
      this.notify(id);
      return;
    }
    this.stale.add(id);
    if (this.isShown(id)) this.readStale(id);
  }

  private goneElsewhere(id: string): void {
    this.stale.delete(id);
    this.invalidateOperations(id);
    if (!this.documents.delete(id)) return;
    this.dropBatchesContaining(id);
    this.notify(id);
  }

  /** Whether a component follows `id` in a tab somebody can see. */
  private isShown(id: string): boolean {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      return false;
    }
    return (this.listeners.get(id)?.size ?? 0) > 0;
  }

  private readShownStale(): void {
    for (const id of [...this.stale]) {
      if (this.isShown(id)) this.readStale(id);
    }
  }

  /** Reads a marked document again; one still on its first read, after it. */
  private readStale(id: string): void {
    const current = this.documents.get(id);
    if (!current || current.status === "rejected") {
      this.stale.delete(id);
    } else if (current.status === "fulfilled") {
      this.stale.delete(id);
      this.revalidate(id, current, current.value);
    } else {
      current.then(
        () => this.stale.has(id) && this.readStale(id),
        () => this.stale.delete(id),
      );
    }
  }

  /**
   * Detach from the window.
   *
   * Swapping this cache out of `window.ph` makes it unreachable to the app
   * but does NOT silence it: the two listeners above stay registered, and
   * every subsequent write makes the dead cache re-fetch every document it
   * still holds. One instance is created per drive, so switching drives a
   * few times left several of them racing on every mutation.
   */
  dispose(): void {
    this.detachListeners?.();
    this.detachListeners = null;
    for (const scopes of this.operationRequests.values()) {
      for (const request of scopes.values()) request.controller.abort();
    }
    this.operationRequests.clear();
    this.operationEntries.clear();
    this.operationListeners.clear();
  }

  /** Fetch with backoff so a transient reactor blip doesn't fail a pane. */
  private async fetchWithRetry(id: string): Promise<PHDocument> {
    let lastError: unknown;
    for (let attempt = 0; attempt < FETCH_RETRIES; attempt += 1) {
      try {
        return await this.fetchDocument(id);
      } catch (error) {
        lastError = error;
        if (!isTransientFetchError(error)) break;
        await delay(300 * (attempt + 1));
      }
    }
    throw lastError;
  }

  /** Run `task` when a concurrency slot frees up. */
  private schedule<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const run = () => {
        this.inFlight += 1;
        task()
          .then(resolve, reject)
          .finally(() => {
            this.inFlight -= 1;
            const next = this.queue.shift();
            if (next) next();
          });
      };
      if (this.inFlight < FETCH_CONCURRENCY) run();
      else this.queue.push(run);
    });
  }

  /** Connect's cache, when it also serves the history of a browser-only `id`. */
  private browserOperations(id: string): IOperationCache | undefined {
    const cache = this.browser?.has(id) ? this.browser.cache : undefined;
    return cache && isOperationCache(cache) ? cache : undefined;
  }

  get(id: string, refetch?: boolean) {
    if (this.browser?.has(id)) {
      return addPromiseState(this.browser.cache.get(id, refetch));
    }
    const current = this.documents.get(id);
    if (current) {
      // Changed while nothing showed it: serve what is held, and read it again.
      if (!refetch && this.stale.has(id) && current.status === "fulfilled") {
        this.readStale(id);
      }
      if (current.status === "pending" || !refetch) return current;
      // Stale-while-revalidate. Replacing a fulfilled entry with a fresh
      // pending promise makes every consumer of `use()` suspend, which
      // unmounts the open editor to the Suspense fallback and destroys
      // transient UI state (scroll position, an in-progress textarea).
      // Keep serving the resolved document and swap it in place only if
      // the server actually has a newer version.
      if (current.status === "fulfilled") {
        this.revalidate(id, current, current.value);
        return current;
      }
    }
    const promise = addPromiseState(
      this.schedule(() => this.fetchWithRetry(id)).then((doc) => {
        // Found in this browser only: Connect's cache serves it from here on.
        if (this.browser?.has(id)) this.documents.delete(id);
        this.notify(id);
        return doc;
      }),
    );
    // Keep a rejected promise cached: getSnapshot must return a stable
    // value or React loops ("getSnapshot should be cached"). The entry
    // clears on the next explicit refetch or MutateDocument event.
    promise.catch(() => this.notify(id));
    this.documents.set(id, promise);
    return promise;
  }

  /**
   * Background freshness poll. Unlike `get(id, true)` this can NEVER
   * introduce a suspension: if nothing is cached yet, or the cached entry
   * is still pending, there is nothing on screen to refresh and we do
   * nothing at all. Only an already-resolved document is revalidated, and
   * that path swaps in place without handing React a pending promise.
   */
  revalidateInBackground(id: string): void {
    const current = this.documents.get(id);
    if (!current || current.status !== "fulfilled") return;
    this.revalidate(id, current, current.value);
  }

  /**
   * Drop only the batches that contain `id`. Clearing ALL of them made one
   * changed document invalidate every list in the app, each of which then
   * rebuilt its promise for data that had not changed.
   */
  private dropBatchesContaining(id: string): void {
    for (const key of [...this.batchPromises.keys()]) {
      if (batchKeyContains(key, id)) this.batchPromises.delete(key);
    }
  }

  getBatch(ids: string[]): Promise<PHDocument[]> {
    const key = ids.join(",");
    const parts = ids.map((id) => this.get(id));
    const cached = this.batchPromises.get(key);
    if (cached && parts.every((part, index) => part === cached.parts[index])) {
      return cached.promise;
    }
    // When every part is already resolved, publish a synchronously
    // fulfilled batch. Otherwise a background revalidation that changed
    // one document would hand `use()` a pending promise and suspend the
    // whole list — the same flash this class avoids for single documents.
    const resolved: PHDocument[] = [];
    let allFulfilled = true;
    for (const part of parts) {
      if (part.status === "fulfilled") resolved.push(part.value);
      else allFulfilled = false;
    }
    if (allFulfilled) {
      const settled = fulfilledPromiseState(resolved);
      this.batchPromises.set(key, { parts, promise: settled });
      return settled;
    }
    const promise = addPromiseState(
      Promise.allSettled(parts).then((results) => {
        const documents: PHDocument[] = [];
        for (const result of results) {
          if (result.status === "fulfilled") documents.push(result.value);
        }
        return documents;
      }),
    );
    this.batchPromises.set(key, { parts, promise });
    return promise;
  }

  subscribe(idOrIds: string | string[], callback: () => void): () => void {
    const ids = Array.isArray(idOrIds) ? idOrIds : [idOrIds];
    for (const id of ids) {
      let set = this.listeners.get(id);
      if (!set) {
        set = new Set();
        this.listeners.set(id, set);
      }
      set.add(callback);
    }
    // A browser-only document changes in Connect's cache, not in this one.
    const offBrowser = this.browser?.cache.subscribe(idOrIds, callback);
    return () => {
      for (const id of ids) this.listeners.get(id)?.delete(callback);
      offBrowser?.();
    };
  }

  /**
   * Fetch in the background and publish only on a real change. Failures
   * are swallowed: the last good document stays on screen and the next
   * tick tries again — a transient reactor blip must not blank a pane.
   */
  private revalidate(
    id: string,
    current: ReturnType<typeof addPromiseState<PHDocument>>,
    previous: PHDocument,
  ): void {
    if (this.revalidating.has(id)) {
      this.askedAgain.add(id);
      return;
    }
    this.revalidating.add(id);
    void this.schedule(() => this.fetchWithRetry(id))
      .then((doc) => {
        // Only supersede the entry we started from; a write that landed
        // mid-flight must win over this older read.
        if (this.documents.get(id) !== current) return;
        if (versionKey(previous) === versionKey(doc)) return;
        this.documents.set(id, fulfilledPromiseState(doc));
        this.dropBatchesContaining(id);
        this.notify(id);
      })
      .catch(() => {
        /* keep the last good document */
      })
      .finally(() => {
        this.revalidating.delete(id);
        if (this.askedAgain.delete(id)) this.revalidateInBackground(id);
      });
  }

  // ---------------------------------------------------------------------
  // IOperationCache
  //
  // Connect's toolbar opens its revision-history panel through
  // `useDocumentOperations`, which reads the cache in `window.ph` and
  // silently serves an empty, never-loading list unless that cache also
  // implements this interface (`isOperationCache` probes for these four
  // methods by name). Before this existed the History button opened an
  // empty panel with no error, while the editors' own History tab — which
  // queries the Switchboard directly — worked, which is what made the
  // fault look like a toolbar bug rather than a missing capability here.
  // ---------------------------------------------------------------------

  getOperationsState(documentId: string, scope: string): OperationsCacheEntry {
    const browser = this.browserOperations(documentId);
    if (browser) return browser.getOperationsState(documentId, scope);
    return (
      this.operationEntries.get(documentId)?.get(scope) ?? IDLE_OPERATIONS_ENTRY
    );
  }

  loadOperations(documentId: string, scope: string, limit: number): void {
    const browser = this.browserOperations(documentId);
    if (browser) return browser.loadOperations(documentId, scope, limit);
    if (!this.fetchOperations) return;
    const current = this.getOperationsState(documentId, scope);
    if (current.status !== "idle") return;
    this.startOperationsPage(
      documentId,
      scope,
      "",
      limit || OPERATIONS_PAGE_LIMIT,
      current,
    );
  }

  loadMoreOperations(documentId: string, scope: string): void {
    const browser = this.browserOperations(documentId);
    if (browser) return browser.loadMoreOperations(documentId, scope);
    if (!this.fetchOperations) return;
    const current = this.getOperationsState(documentId, scope);
    const request = this.operationRequests.get(documentId)?.get(scope);
    if (
      current.status !== "success" ||
      !current.hasNextPage ||
      !request?.nextCursor
    ) {
      return;
    }
    this.startOperationsPage(
      documentId,
      scope,
      request.nextCursor,
      request.limit,
      current,
    );
  }

  invalidateOperations(documentId: string): void {
    this.browserOperations(documentId)?.invalidateOperations(documentId);
    const requests = this.operationRequests.get(documentId);
    if (requests) {
      for (const request of requests.values()) request.controller.abort();
      this.operationRequests.delete(documentId);
    }
    if (this.operationEntries.delete(documentId)) {
      this.notifyOperations(documentId);
    }
  }

  /**
   * Reads the history of a document changed elsewhere again, keeping what is on
   * screen until the answer is here. History only grows, so a history read to
   * its end needs just the operations after the last one.
   */
  private refreshOperations(documentId: string): void {
    const scopes = this.operationEntries.get(documentId);
    if (!scopes) return;
    for (const entry of scopes.values()) {
      if (entry.status !== "success" || entry.hasNextPage) {
        this.invalidateOperations(documentId);
        return;
      }
    }
    for (const [scope, entry] of [...scopes]) {
      const request = this.operationRequests.get(documentId)?.get(scope);
      request?.controller.abort();
      this.startOperationsPage(
        documentId,
        scope,
        "",
        request?.limit ?? OPERATIONS_PAGE_LIMIT,
        entry,
        entry.operations.reduce((last, { index }) => Math.max(last, index), -1) + 1,
      );
    }
  }

  subscribeOperations(documentId: string, callback: () => void): () => void {
    let set = this.operationListeners.get(documentId);
    if (!set) {
      set = new Set();
      this.operationListeners.set(documentId, set);
    }
    set.add(callback);
    const cache = this.browser?.cache;
    const offBrowser =
      cache && isOperationCache(cache)
        ? cache.subscribeOperations(documentId, callback)
        : undefined;
    return () => {
      this.operationListeners.get(documentId)?.delete(callback);
      offBrowser?.();
    };
  }

  /**
   * Fetch one page and append it. Pages arrive oldest first, so appending
   * keeps the list in revision order. An aborted request settles into
   * nothing: its entry has already been dropped or superseded.
   */
  private startOperationsPage(
    documentId: string,
    scope: string,
    cursor: string,
    limit: number,
    current: OperationsCacheEntry,
    sinceRevision?: number,
  ): void {
    const fetchOperations = this.fetchOperations;
    if (!fetchOperations) return;
    const controller = new AbortController();
    this.setOperationsRequest(documentId, scope, {
      controller,
      nextCursor: undefined,
      limit,
    });
    this.setOperationsEntry(documentId, scope, {
      ...current,
      status: "pending",
    });
    fetchOperations(documentId, scope, cursor, limit, controller.signal, sinceRevision).then(
      (page) => {
        if (controller.signal.aborted) return;
        const latest = this.getOperationsState(documentId, scope);
        this.setOperationsRequest(documentId, scope, {
          controller,
          nextCursor: page.nextCursor,
          limit,
        });
        this.setOperationsEntry(documentId, scope, {
          status: "success",
          operations: [...latest.operations, ...page.results],
          error: undefined,
          hasNextPage: !!page.nextCursor,
        });
      },
      (reason: unknown) => {
        if (controller.signal.aborted) return;
        const latest = this.getOperationsState(documentId, scope);
        this.setOperationsEntry(documentId, scope, {
          ...latest,
          status: "error",
          error: reason,
        });
      },
    );
  }

  private setOperationsEntry(
    documentId: string,
    scope: string,
    entry: OperationsCacheEntry,
  ): void {
    const scopes =
      this.operationEntries.get(documentId) ??
      new Map<string, OperationsCacheEntry>();
    scopes.set(scope, entry);
    this.operationEntries.set(documentId, scopes);
    this.notifyOperations(documentId);
  }

  private setOperationsRequest(
    documentId: string,
    scope: string,
    request: OperationsRequest,
  ): void {
    const scopes =
      this.operationRequests.get(documentId) ??
      new Map<string, OperationsRequest>();
    scopes.set(scope, request);
    this.operationRequests.set(documentId, scopes);
  }

  private notifyOperations(documentId: string): void {
    for (const callback of this.operationListeners.get(documentId) ?? []) {
      try {
        callback();
      } catch {
        /* a broken subscriber must not break the rest */
      }
    }
  }

  private notify(id: string): void {
    for (const callback of this.listeners.get(id) ?? []) {
      try {
        callback();
      } catch {
        /* a broken subscriber must not break the rest */
      }
    }
  }
}

/**
 * Methods rerouted to the GraphQL client. Each takes the document
 * identifier as its first argument — the routing contract this hybrid
 * depends on. The drive document is rerouted too: its local copy is a
 * stub (nothing syncs), while the server copy is always current.
 *
 * Undo and redo are here since 6.2.3-dev.91, where a new document is
 * base-reducer 3: the document toolbar no longer dispatches UNDO for one (that
 * went through `execute`), it calls `undoRedoAvailability`, `undo` and `redo`
 * on the client. Left on the worker they ask a replica that does not hold the
 * document, and both buttons stay disabled.
 */
const REROUTED_METHODS = [
  "get",
  "execute",
  "getOperations",
  "deleteDocument",
  "create",
  "undo",
  "redo",
  "undoRedoAvailability",
  "undoRedoTargets",
] as const;

/** Write-shaped methods that must announce the mutation to the cache. */
const ANNOUNCING_METHODS = new Set(["execute", "deleteDocument", "undo", "redo"]);

/**
 * The same reroute on the client's read and write halves (6.2.3-dev.85), which
 * Connect's hooks call since 6.2.3-dev.90 instead of the top-level methods:
 * every editor dispatch is `write.execute`, and the router resolves the node a
 * URL opens through `read.drives.getNode` and `listNodes`. Left on the worker,
 * a dispatch lands in the local replica this mode never syncs, and no vault
 * document opens at all: the router finds no node there and drops it from the
 * URL. Whatever is not listed (the model registry, `find`, drive writes) stays
 * on the worker, as at the top level. Undo and redo are not here: the
 * Switchboard client answers them on the client itself only (6.3.0-dev.1; its
 * write half is `create`, `deleteDocument` and `execute`), which is where the
 * toolbar calls them.
 */
const READ_REROUTED = ["get", "getOperations"] as const;
const WRITE_REROUTED = ["execute", "create", "deleteDocument"] as const;
/** Node reads that go to the Switchboard for the vault's own drive only. */
const NODE_READS = ["getNode", "listNodes"] as const;

const listed = (names: readonly string[], prop: string | symbol): boolean =>
  typeof prop === "string" && names.includes(prop);

/** `target[prop]`, bound to `target` when it is a method. */
function member(target: AnyClient, prop: string | symbol): unknown {
  const value = Reflect.get(target, prop);
  return typeof value === "function"
    ? (value as (...a: unknown[]) => unknown).bind(target)
    : value;
}

/** Calls `holder[prop]` with `args`; throws, naming it, when the holder lacks it. */
function call(holder: AnyClient, prop: string, args: unknown[]): unknown {
  const fn = holder[prop] as ((...a: unknown[]) => unknown) | undefined;
  if (typeof fn !== "function") {
    throw new Error(`The Switchboard client has no ${prop}`);
  }
  return fn.apply(holder, args);
}

/**
 * A write handle whose `document()` announces the write once it reads back.
 * For the vault's drive `readable` does too: Connect's rename waits on that
 * alone, and the tree is read again only when the drive is announced.
 */
function announcingHandle(handle: unknown, identifier: string, isDrive: boolean): unknown {
  if (!handle || typeof handle !== "object") return handle;
  return new Proxy(handle as AnyClient, {
    get(target, prop) {
      if (prop === "readable" && isDrive) {
        return tap(target.readable, () => announceDocumentMutation(identifier));
      }
      if (prop !== "document") return member(target, prop);
      return (...args: unknown[]) =>
        Promise.resolve(call(target, "document", args)).then((value: unknown) => {
          announceDocumentMutation(identifier);
          return value;
        });
    },
  });
}

/** A value handed on once `seen` has run: for marking a call that succeeded. */
function tap(result: unknown, seen: () => void): unknown {
  if (!(result instanceof Promise)) return result;
  return (result as Promise<unknown>).then((value: unknown) => {
    seen();
    return value;
  });
}

/**
 * Runs one rerouted call where its document lives: on the Switchboard, as
 * every such call did, unless the document is this browser's alone. A call
 * with no identifier (`create`) is the Switchboard's while a vault is on
 * screen, and another app's otherwise.
 */
function routeByDocument(
  documents: BrowserOnlyDocuments,
  prop: string,
  args: unknown[],
  onSwitchboard: () => unknown,
  inBrowser: (() => unknown) | undefined,
): unknown {
  const identifier = args[0];
  if (!inBrowser) return onSwitchboard();
  if (typeof identifier !== "string") {
    return vaultOnScreen() ? onSwitchboard() : inBrowser();
  }
  if (prop === "get") {
    return documents.read(
      identifier,
      () => Promise.resolve(onSwitchboard()),
      () => Promise.resolve(inBrowser()),
    );
  }
  if (documents.has(identifier)) return inBrowser();
  if (documents.isOnSwitchboard(identifier)) return onSwitchboard();
  return documents.holds(identifier).then((browserOnly) =>
    browserOnly
      ? inBrowser()
      : tap(onSwitchboard(), () => documents.sawOnSwitchboard(identifier)),
  );
}

/** `holder[prop]` as a call, when the holder has it. */
function callOn(
  holder: AnyClient | undefined,
  prop: string,
  args: unknown[],
): (() => unknown) | undefined {
  return holder && typeof holder[prop] === "function"
    ? () => call(holder, prop, args)
    : undefined;
}

/**
 * The worker's read and write halves with the listed members rerouted to the
 * remote client's. Undefined for a half the worker does not have (a Connect
 * from before the split), exactly as before.
 */
function rerouteHalves(
  worker: AnyClient,
  remote: AnyClient,
  isVaultDrive: (identifier: unknown) => boolean,
  documents: BrowserOnlyDocuments,
): { read: unknown; write: unknown } {
  const workerRead = worker.read as AnyClient | undefined;
  const workerWrite = worker.write as AnyClient | undefined;
  const remoteRead = remote.read as AnyClient | undefined;
  const remoteWrite = remote.write as AnyClient | undefined;

  const workerDrives = workerRead?.drives as AnyClient | undefined;
  const remoteDrives = remoteRead?.drives as AnyClient | undefined;
  const drives =
    workerDrives &&
    new Proxy(workerDrives, {
      get(target, prop) {
        if (remoteDrives && listed(NODE_READS, prop)) {
          return (...args: unknown[]) =>
            isVaultDrive(args[0])
              ? call(remoteDrives, prop as string, args)
              : call(target, prop as string, args);
        }
        return member(target, prop);
      },
    });

  const read =
    workerRead &&
    new Proxy(workerRead, {
      get(target, prop) {
        if (prop === "drives" && drives) return drives;
        if (remoteRead && listed(READ_REROUTED, prop)) {
          return (...args: unknown[]) =>
            routeByDocument(
              documents,
              prop as string,
              args,
              () => call(remoteRead, prop as string, args),
              callOn(target, prop as string, args),
            );
        }
        return member(target, prop);
      },
    });

  const write =
    workerWrite &&
    new Proxy(workerWrite, {
      get(target, prop) {
        if (!remoteWrite || !listed(WRITE_REROUTED, prop)) return member(target, prop);
        const onSwitchboard = (args: unknown[]) => {
          const identifier = args[0];
          const result = call(remoteWrite, prop as string, args);
          if (typeof identifier !== "string" || !(result instanceof Promise)) return result;
          if (prop === "execute") {
            return (result as Promise<unknown>).then((handle: unknown) => announcingHandle(handle, identifier, isVaultDrive(identifier)));
          }
          if (prop === "deleteDocument") {
            return (result as Promise<unknown>).then((handle: unknown) => {
              announceDocumentMutation(identifier);
              return handle;
            });
          }
          return result;
        };
        return (...args: unknown[]) =>
          routeByDocument(
            documents,
            prop as string,
            args,
            () => onSwitchboard(args),
            callOn(target, prop as string, args),
          );
      },
    });

  return { read, write };
}

const activeListeners = new Set<() => void>();

/** Sets which drive the swap is in place for, and tells whoever watches. */
function setActive(next: typeof active): void {
  active = next;
  for (const listener of [...activeListeners]) listener();
}

/** Whether the client and cache swap is in place for this drive. */
export function remoteFirstActiveFor(driveId: string): boolean {
  return active?.driveId === driveId && active.handle.inPlace();
}

/**
 * Calls `listener` whenever the swap is put in place or taken back. With
 * `remoteFirstActiveFor`, the pair React's `useSyncExternalStore` takes.
 */
export function subscribeRemoteFirst(listener: () => void): () => void {
  activeListeners.add(listener);
  return () => void activeListeners.delete(listener);
}

/** Calls `onChange` for every document change Connect's own client announces. */
function followConnect(
  client: AnyClient | undefined,
  onChange: (event: ConnectChangeEvent) => void,
): () => void {
  const reads = client?.read as AnyClient | undefined;
  const subscribe = callOn(reads, "subscribe", [{}, onChange]) ?? callOn(client, "subscribe", [{}, onChange]);
  const stop = subscribe?.();
  return typeof stop === "function" ? (stop as () => void) : () => undefined;
}

export function enableRemoteFirst(options: {
  endpoint: string;
  driveId: string;
  driveSlug?: string;
}): RemoteFirstHandle {
  // Re-entrant per drive: React StrictMode double-mounts effects, and
  // an editor remount must not stack proxies on top of proxies.
  if (active && remoteFirstActiveFor(options.driveId)) return active.handle;
  active?.handle.restore();

  suppressSentryWebVitalsNoise();
  const previousClient = phSlots().reactorClient;
  const previousCache = phSlots().documentCache;
  // A host that already installed a Switchboard-backed client — the desktop
  // app — owns its auth and realtime. Reuse it: a second client would mean two
  // sockets and one client routed through another for nothing. Only a host
  // that declared itself (shared/host-config.ts) qualifies: a
  // GraphQLReactorClient found in the slot without a declaration keeps the
  // Connect path below, so the vault's own auth middleware and error
  // reporting (shared/vault-client.ts) stay in front of it.
  const hostClient =
    isDesktopHost() && isGraphQLReactorClient(previousClient)
      ? previousClient
      : undefined;
  const remoteClient = hostClient ?? vaultClientFor(options.endpoint);
  // The browser's own documents stay with Connect's client and cache. A host
  // whose client is already the Switchboard's has none.
  const workerClient =
    previousClient && !hostClient
      ? (previousClient as unknown as AnyClient)
      : undefined;
  const workerGet = (id: string) =>
    callOn(workerClient?.read as AnyClient | undefined, "get", [id]) ??
    callOn(workerClient, "get", [id]);
  const browserGet = workerGet("probe")
    ? (id: string) => Promise.resolve(workerGet(id)?.())
    : undefined;
  const documents = new BrowserOnlyDocuments(
    { switchboard: (id) => remoteClient.get(id), browser: browserGet },
    options.driveSlug ? [options.driveId, options.driveSlug] : [options.driveId],
    isAnotherApps,
  );
  // What this vault put in the client slot, if anything: restore hands the
  // slot back only while it still holds this.
  let installedClient: unknown;
  if (previousClient && !hostClient) {
    const worker = previousClient as unknown as AnyClient;
    const remote = remoteClient as unknown as AnyClient;
    const halves = rerouteHalves(
      worker,
      remote,
      (identifier) =>
        identifier === options.driveId ||
        (options.driveSlug !== undefined && identifier === options.driveSlug) ||
        isVaultDriveRef(identifier),
      documents,
    );

    const hybrid = new Proxy(worker, {
      get(target, prop, receiver) {
        if ((prop === "read" || prop === "write") && halves[prop] !== undefined) {
          return halves[prop];
        }
        if (
          (REROUTED_METHODS as readonly string[]).includes(prop as string)
        ) {
          const onSwitchboard = (args: unknown[]) => {
            const identifier = args[0];
            const fn = remote[prop] as (...a: unknown[]) => unknown;
            const result = fn.apply(remote, args);
            if (
              ANNOUNCING_METHODS.has(prop as string) &&
              typeof identifier === "string" &&
              result instanceof Promise
            ) {
              // Announce after the server accepted the write so the
              // GraphQL document cache refetches for every subscriber.
              // `instanceof Promise` narrows `unknown` to `Promise<any>`,
              // so re-assert `unknown` to keep the return type safe.
              return (result as Promise<unknown>).then((value: unknown) => {
                announceDocumentMutation(identifier);
                return value;
              });
            }
            return result;
          };
          return (...args: unknown[]) =>
            routeByDocument(
              documents,
              prop as string,
              args,
              () => onSwitchboard(args),
              callOn(target, prop as string, args),
            );
        }
        const value = Reflect.get(target, prop, receiver);
        // Preserve `this` for pass-through methods on the worker client.
        if (typeof value === "function") {
          return (value as (...a: unknown[]) => unknown).bind(target);
        }
        return value;
      },
    });

    installedClient = hybrid;
    setReactorClient(hybrid as never);
  }

  const vaultCache = new VaultDocumentCache(
    (id) =>
      documents.read(
        id,
        () => remoteClient.get(id),
        // Connect's cache is asked only for a document its reactor holds: it
        // keeps a failed read, and reports it as an unhandled rejection.
        previousCache && browserGet
          ? () => browserGet(id).then(() => previousCache.get(id))
          : undefined,
      ),
    // Operation history for the toolbar's revision panel. The hybrid client
    // reroutes `getOperations` to this same remote client, so history comes
    // from the Switchboard rather than the (deliberately unpopulated) local
    // replica — the same source the editors' own History tab reads.
    async (id, scope, cursor, limit, signal, sinceRevision) => {
      const page = await remoteClient.getOperations(
        id,
        { scopes: [scope] },
        sinceRevision === undefined ? undefined : { sinceRevision },
        { cursor, limit },
        signal,
      );
      return {
        results: page.results,
        nextCursor: page.nextCursor,
      };
    },
    previousCache && browserGet
      ? { has: (id) => documents.has(id), cache: previousCache }
      : undefined,
  );
  setDocumentCache(vaultCache);
  // Every other app's documents still sync into this browser, and Connect says
  // so on its own client. The vault's own do not: its live feed covers those.
  const stopFollowing = followConnect(workerClient, (event) => vaultCache.followChanges(event));

  const handle: RemoteFirstHandle = {
    remoteClient,
    inPlace: () => {
      const slots = phSlots();
      return (
        slots.documentCache === vaultCache &&
        (installedClient === undefined || slots.reactorClient === installedClient)
      );
    },
    restore: () => {
      // Silence this cache before handing the slot back, or it keeps
      // revalidating from the window events it is still subscribed to.
      stopFollowing();
      vaultCache.dispose();
      // Hand a slot back only while it still holds what this vault put there.
      // The host may have moved the window on since: the desktop app switches
      // back to its local engine when a vault on a server closes, before this
      // app unmounts, and restoring over that would leave every later read
      // asking the server this vault came from. A reused host client was
      // never replaced, so it is never restored.
      const slots = phSlots();
      if (
        previousClient &&
        installedClient !== undefined &&
        slots.reactorClient === installedClient
      ) {
        setReactorClient(previousClient);
      }
      if (previousCache && slots.documentCache === vaultCache) {
        setDocumentCache(previousCache);
      }
      if (active?.driveId === options.driveId) setActive(null);
    },
  };
  setActive({ driveId: options.driveId, handle });
  return handle;
}
