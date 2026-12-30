/**
 * Single-query sidebar metadata source for the Knowledge Vault editor.
 *
 * Replaces the old per-document fetch loop (`useDocumentsSafe` ×348)
 * with one GraphQL call to the `knowledgeGraph` subgraph. The subgraph
 * reads from a relational projection (`graph_nodes`, `graph_topics`,
 * `graph_edges`) maintained by the in-process `GraphIndexerProcessor`.
 *
 * Why this is fast:
 * - One round-trip instead of N (348+ for our vault).
 * - Returns only the metadata the sidebar/list views actually need —
 *   not the full document state with operation history.
 * - The processor pre-denormalizes joins (topics already joined per
 *   node), so no client-side stitching.
 *
 * Why this is resilient:
 * - The hook returns `{ nodes, edges, isLoading, error, refetch }`.
 *   Callers render an error state instead of crashing if the subgraph
 *   is unreachable, and can offer a manual retry.
 * - On first open of a drive, the processor's historical replay may
 *   not yet be done. The hook auto-refetches when the drive's file
 *   node count changes (a new doc landed → likely time to refresh).
 *   Initial empty state is shown gracefully; it fills in as the
 *   processor catches up.
 *
 * `isLoading` means "the first fetch for this drive has not settled
 * yet" — it starts `true`, so a caller that has no data can honestly
 * say "loading" instead of "empty", and it does NOT flip back to true
 * on the periodic refetches (data is retained, so nothing would be
 * gained by blanking the UI every 60s).
 *
 * Cold-start cost is real: the subgraph query and the drive-tree query
 * are each multi-second on a ~1.5k-note vault. Three things cut the
 * perceived cost:
 *  1. The two queries run in PARALLEL (they used to be chained, making
 *     first paint the sum of both).
 *  2. Concurrent hook instances share one in-flight request. React does
 *     not dedupe hook calls, and `DriveExplorer` mounts `useKnowledgeNotes`
 *     and `useKnowledgeMocs` together — that was 2× every query.
 *  3. The resolved snapshot is cached in memory and in `sessionStorage`,
 *     so remounts and page reloads paint immediately from cache while
 *     the live fetch runs behind it (`isLoading` stays true until it
 *     lands — what's on screen is cached, not fresh).
 *
 * The full per-document state is still fetched lazily when the user
 * opens a single note (via `useDocumentByIdSafe`).
 */
import { authHeaders } from "../../shared/authed-fetch.js";
import { fetchKnowledgeGraph } from "../../shared/knowledge-graph-route.js";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  useFileNodesInSelectedDrive,
  useSelectedDriveId,
} from "@powerhousedao/reactor-browser";
import {
  resolveKnowledgeGraphEndpoint,
  resolveReactorEndpoint,
} from "./subgraph-endpoint.js";
import {
  debounced,
  isVaultLive,
  onVaultRemoteChange,
} from "../../shared/vault-live.js";

export type GraphNodeMetadata = {
  documentId: string;
  title: string | null;
  description: string | null;
  noteType: string | null;
  status: string | null;
  topics: string[];
  author: string | null;
  sourceOrigin: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  /**
   * `bai/knowledge-note`, `bai/moc`, `bai/tension`, `bai/observation`,
   * `bai/research-claim`. Undefined only from a snapshot cached before the
   * field existed; treat as a knowledge note.
   */
  documentType?: string | null;
};

export type GraphEdgeMetadata = {
  id: string;
  sourceDocumentId: string;
  targetDocumentId: string;
  linkType: string | null;
  targetTitle: string | null;
  /** Why the edge exists — the articulation, from relationship metadata. */
  reason: string | null;
  /** grounded | established | speculative, when given. */
  confidence: string | null;
};

/**
 * A node in the drive's tree, sourced directly from the reactor. Used
 * to bypass Connect's local drive-document cache when it goes out of
 * sync (the persistent "0 file nodes despite 398 on server" symptom).
 */
export type DriveFileNode = {
  id: string;
  name: string;
  documentType: string;
  parentFolder: string | null;
};

export type DriveTreeNode = {
  id: string;
  name: string;
  kind: "file" | "folder";
  documentType?: string;
  parentFolder: string | null;
};

export type GraphMetadata = {
  nodes: GraphNodeMetadata[];
  edges: GraphEdgeMetadata[];
  /** Map by `documentId` for O(1) lookup. */
  nodeMap: Map<string, GraphNodeMetadata>;
  /** Drive file nodes fetched authoritatively from the reactor. */
  fileNodes: DriveFileNode[];
  /** All drive nodes (folders + files) fetched from the reactor. */
  allNodes: DriveTreeNode[];
  /**
   * True until the first fetch for the selected drive settles. Stays
   * false across the periodic refetches (previous data is retained), and
   * can be true while cached data is already on screen — meaning "what
   * you see may be stale", never "there is nothing".
   */
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
};

const NODES_QUERY = `
  query GraphNodes($driveId: ID!) {
    knowledgeGraphNodes(driveId: $driveId) {
      documentId
      title
      description
      noteType
      status
      topics
      author
      sourceOrigin
      createdAt
      updatedAt
      documentType
    }
    knowledgeGraphEdges(driveId: $driveId) {
      sourceDocumentId
      targetDocumentId
      linkType
      reason
      confidence
    }
  }
`;

const DRIVE_TREE_QUERY = `
  query DriveTree($id: String!) {
    document(idOrSlug: $id) {
      document { state }
    }
  }
`;

type RawResponse = {
  data?: {
    knowledgeGraphNodes?: GraphNodeMetadata[];
    knowledgeGraphEdges?: Omit<GraphEdgeMetadata, "id" | "targetTitle">[];
  };
  errors?: { message?: string }[];
};

type DriveTreeRaw = {
  data?: {
    document?: { document?: { state?: { global?: { nodes?: unknown[] } } } };
  };
  errors?: { message?: string }[];
};

const EMPTY_NODES: GraphNodeMetadata[] = [];
const EMPTY_EDGES: GraphEdgeMetadata[] = [];
const EMPTY_TREE: DriveTreeNode[] = [];

/* ------------------------------------------------------------------ */
/*  Snapshot cache (warm start)                                       */
/* ------------------------------------------------------------------ */

type GraphSnapshot = {
  nodes: GraphNodeMetadata[];
  edges: GraphEdgeMetadata[];
  allNodes: DriveTreeNode[];
};

/**
 * Bump when the shape of anything inside a snapshot changes — a stale
 * shape from a previous deploy is then simply ignored, not adapted.
 */
const SNAPSHOT_VERSION = "v1";
const SNAPSHOT_KEY_PREFIX = "bai-graph-snapshot";

/**
 * Snapshots are big: nodes ≈ 0.9 MB and edges ≈ 2.3 MB of JSON for a
 * 1.5k-note vault. `sessionStorage` quota is ~5 MB per origin, so a
 * full snapshot is persisted only when it fits comfortably; above the
 * cap the edge list is dropped (the sidebar and note list don't need
 * it) and only nodes + drive tree are kept.
 */
const MAX_SNAPSHOT_CHARS = 3_000_000;

/** Don't re-serialise for every hook instance that resolves together. */
const PERSIST_THROTTLE_MS = 5_000;

/** Snapshots are megabytes each; keep the working set small. */
const MAX_MEMORY_SNAPSHOTS = 3;

/** Snapshots fetched during this page load, shared by all hook instances. */
const memorySnapshots = new Map<string, GraphSnapshot>();
/** The `refreshGeneration` for which each `memorySnapshots` entry was fetched, and when. */
const snapshotGeneration = new Map<string, { generation: number; at: number }>();
/** In-flight fetches, so N instances mounting together make 1 request. */
const inflightFetches = new Map<string, Promise<FetchOutcome>>();
const lastPersistedAt = new Map<string, number>();

/** Test seam: clear in-memory graph snapshot cache and generation stamps. */
export function clearGraphSnapshotCache(): void {
  memorySnapshots.clear();
  snapshotGeneration.clear();
  inflightFetches.clear();
  lastPersistedAt.clear();
}

function snapshotKey(driveId: string): string {
  return `${SNAPSHOT_KEY_PREFIX}:${SNAPSHOT_VERSION}:${driveId}`;
}

function readSessionSnapshot(driveId: string): GraphSnapshot | null {
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(snapshotKey(driveId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GraphSnapshot>;
    // Anything that isn't the expected shape is treated as absent.
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.allNodes)) {
      return null;
    }
    if (parsed.nodes.length === 0 && parsed.allNodes.length === 0) return null;
    return {
      nodes: parsed.nodes,
      edges: Array.isArray(parsed.edges) ? parsed.edges : EMPTY_EDGES,
      allNodes: parsed.allNodes,
    };
  } catch {
    // Corrupt entry / storage disabled — warm start is best-effort.
    return null;
  }
}

function writeSessionSnapshot(driveId: string, snapshot: GraphSnapshot): void {
  if (typeof sessionStorage === "undefined") return;
  const key = snapshotKey(driveId);
  // Tier down rather than fail: full snapshot, then nodes + tree only.
  const attempts: GraphSnapshot[] = [
    snapshot,
    { ...snapshot, edges: EMPTY_EDGES },
  ];
  for (const attempt of attempts) {
    try {
      const json = JSON.stringify(attempt);
      if (json.length > MAX_SNAPSHOT_CHARS) continue;
      sessionStorage.setItem(key, json);
      pruneOtherSnapshots(key);
      return;
    } catch {
      // QuotaExceededError (or a serialisation failure) — try smaller.
    }
  }
}

/**
 * Only the selected drive's snapshot is worth keeping: one per drive
 * would eat the whole origin quota and make the next write fail.
 */
function pruneOtherSnapshots(keepKey: string): void {
  try {
    const stale: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && key !== keepKey && key.startsWith(SNAPSHOT_KEY_PREFIX)) {
        stale.push(key);
      }
    }
    for (const key of stale) sessionStorage.removeItem(key);
  } catch {
    // Best-effort housekeeping.
  }
}

function cacheSnapshot(
  driveId: string,
  snapshot: GraphSnapshot,
  generation?: number,
): void {
  if (generation !== undefined) {
    // An older fetch that ends last must not replace the newer one.
    const known = snapshotGeneration.get(driveId)?.generation ?? -1;
    if (known > generation) return;
    snapshotGeneration.set(driveId, { generation, at: Date.now() });
  }
  memorySnapshots.set(driveId, snapshot);
  for (const key of memorySnapshots.keys()) {
    if (memorySnapshots.size <= MAX_MEMORY_SNAPSHOTS) break;
    if (key !== driveId) {
      memorySnapshots.delete(key);
      snapshotGeneration.delete(key);
    }
  }
  const now = Date.now();
  const last = lastPersistedAt.get(driveId) ?? 0;
  if (now - last < PERSIST_THROTTLE_MS) return;
  lastPersistedAt.set(driveId, now);
  // Serialising megabytes blocks the main thread for tens of ms. Do it
  // after the UI has painted the data we just received.
  setTimeout(() => writeSessionSnapshot(driveId, snapshot), 500);
}

/* ------------------------------------------------------------------ */
/*  Fetch                                                             */
/* ------------------------------------------------------------------ */

/**
 * Result of one refresh. Each leg is `null` when that request failed,
 * so a caller can keep the data it already has for the failed leg
 * instead of blanking the UI on a transient network error.
 */
type FetchOutcome = {
  graph: { nodes: GraphNodeMetadata[]; edges: GraphEdgeMetadata[] } | null;
  allNodes: DriveTreeNode[] | null;
  error: Error | null;
};

async function fetchDriveAllNodes(driveId: string): Promise<DriveTreeNode[]> {
  const res = await fetch(resolveReactorEndpoint(), {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({
      query: DRIVE_TREE_QUERY,
      variables: { id: driveId },
    }),
  });
  // Throws rather than returning `[]` so the caller can tell "the drive
  // tree request failed" (keep what we have) from "the drive is empty".
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching drive tree`);
  }
  const json = (await res.json()) as DriveTreeRaw;
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message ?? "?").join("; "));
  }
  const nodes = json.data?.document?.document?.state?.global?.nodes ?? [];
  return nodes
    .filter(
      (
        n,
      ): n is {
        id: string;
        name: string;
        kind: string;
        documentType?: string;
        parentFolder?: string | null;
      } =>
        typeof n === "object" &&
        n !== null &&
        ((n as { kind?: string }).kind === "file" ||
          (n as { kind?: string }).kind === "folder"),
    )
    .map((n) => ({
      id: n.id,
      name: n.name,
      kind: n.kind as "file" | "folder",
      documentType: n.documentType ?? undefined,
      parentFolder: n.parentFolder ?? null,
    }));
}

async function fetchGraphNodesAndEdges(
  driveId: string,
): Promise<{ nodes: GraphNodeMetadata[]; edges: GraphEdgeMetadata[] }> {
  const endpoint = resolveKnowledgeGraphEndpoint();
  const res = await fetchKnowledgeGraph(endpoint, {
    method: "POST",
    headers: await authHeaders(),
    body: JSON.stringify({ query: NODES_QUERY, variables: { driveId } }),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${endpoint}`);
  }
  const json = (await res.json()) as RawResponse;
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message ?? "?").join("; "));
  }
  const nodes = json.data?.knowledgeGraphNodes ?? EMPTY_NODES;
  const titles = new Map(nodes.map((n) => [n.documentId, n.title]));
  // Not asked for, as they repeat what the answer holds: about 1 MB in a big
  // vault. The id is put together the way the indexer does it.
  const edges = json.data?.knowledgeGraphEdges?.map((e) => ({
    ...e,
    id: `${e.sourceDocumentId}-${e.targetDocumentId}-${e.linkType}`,
    targetTitle: titles.get(e.targetDocumentId) ?? null,
  }));
  return { nodes, edges: edges ?? EMPTY_EDGES };
}

/**
 * One refresh: subgraph metadata and the drive tree, fetched in
 * parallel. They were previously chained, which made the cold first
 * paint the SUM of two multi-second queries; nothing in either depends
 * on the other. A failure in one leg no longer hides the other.
 */
async function fetchGraphSnapshot(driveId: string): Promise<FetchOutcome> {
  const [graphResult, treeResult] = await Promise.allSettled([
    fetchGraphNodesAndEdges(driveId),
    fetchDriveAllNodes(driveId),
  ]);

  const failures = [graphResult, treeResult]
    .filter((r): r is PromiseRejectedResult => r.status === "rejected")
    .map((r) =>
      r.reason instanceof Error ? r.reason.message : String(r.reason),
    );
  if (failures.length > 0) {
    console.warn("[useGraphMetadata] fetch failed:", failures.join("; "));
  }

  return {
    graph: graphResult.status === "fulfilled" ? graphResult.value : null,
    allNodes: treeResult.status === "fulfilled" ? treeResult.value : null,
    error: failures.length > 0 ? new Error(failures.join("; ")) : null,
  };
}

/** How long a snapshot is good for while nobody tells this page of changes. */
const UNTOLD_SNAPSHOT_MS = 10_000;

/**
 * Share an in-flight refresh between hook instances, and reuse a snapshot
 * already fetched for the same `refreshGeneration`.
 *
 * `useKnowledgeNotes` and `useKnowledgeMocs` mount in `DriveExplorer`, and
 * child views / document editors mount additional instances on navigation.
 * Without the generation check, every view switch or note click re-fetched
 * ~3.5 MB of identical nodes, edges, and drive tree even seconds after the
 * previous load landed. Without the live feed a change doesn't raise the
 * generation, so there a snapshot is only reused for a moment.
 */
export function loadGraphSnapshot(
  driveId: string,
  generation: number = refreshGeneration,
  fetcher: (id: string) => Promise<FetchOutcome> = fetchGraphSnapshot,
): Promise<FetchOutcome> {
  const cached = memorySnapshots.get(driveId);
  const fetched = snapshotGeneration.get(driveId);
  if (
    cached &&
    fetched?.generation === generation &&
    (isVaultLive() || Date.now() - fetched.at < UNTOLD_SNAPSHOT_MS)
  ) {
    return Promise.resolve({
      graph: { nodes: cached.nodes, edges: cached.edges },
      allNodes: cached.allNodes,
      error: null,
    });
  }
  // One that began before the change this is asked for would not show it.
  const inflightKey = `${generation}:${driveId}`;
  const existing = inflightFetches.get(inflightKey);
  if (existing) return existing;
  const pending = fetcher(driveId)
    .then((outcome) => {
      if (outcome.graph && outcome.allNodes && !outcome.error) {
        cacheSnapshot(
          driveId,
          {
            nodes: outcome.graph.nodes,
            edges: outcome.graph.edges,
            allNodes: outcome.allNodes,
          },
          generation,
        );
      }
      return outcome;
    })
    .finally(() => {
      inflightFetches.delete(inflightKey);
    });
  inflightFetches.set(inflightKey, pending);
  return pending;
}

/** Document types whose changes the graph projection reflects. */
const PROJECTED_TYPES: ReadonlySet<string> = new Set([
  "bai/knowledge-note",
  "bai/moc",
  "bai/tension",
  "bai/observation",
  "bai/research-claim",
  // Before the drive snapshot exists the type may be unknown.
  "",
]);

/** Whether a remote change can alter what this projection reports. */
export function projectionAffected(change: {
  structural: boolean;
  documents: Array<{ documentType: string | null }>;
}): boolean {
  if (change.structural) return true;
  return change.documents.some((d) =>
    PROJECTED_TYPES.has(d.documentType ?? ""),
  );
}

/**
 * ONE refresh signal for the whole process.
 *
 * `useGraphMetadata` is called independently by `useKnowledgeNotes`,
 * `useKnowledgeMocs` and `useKnowledgeTensions` — and `DriveExplorer` mounts
 * all three, so three instances are always live. Each used to own a 60 s
 * timer, its own change-feed subscription and its own `refetchKey`, while one
 * refresh costs ~0.9 MB of nodes + ~2.3 MB of edges + a ~300 kB drive tree.
 * `loadGraphSnapshot` dedupes only CONCURRENT fetches, so the moment those
 * three timers drifted apart the same refresh was paid for three times —
 * about 10 MB per cycle for data that is identical in all three.
 *
 * A single generation counter fixes it structurally rather than by tuning:
 * every instance observes the same bump in the same commit, so their fetches
 * are concurrent by construction and collapse into one request.
 */
let refreshGeneration = 0;
const generationListeners = new Set<() => void>();

function bumpGeneration(): void {
  refreshGeneration++;
  for (const notify of [...generationListeners]) notify();
}

export function subscribeGeneration(notify: () => void): () => void {
  generationListeners.add(notify);
  return () => {
    generationListeners.delete(notify);
  };
}

export function getGeneration(): number {
  return refreshGeneration;
}

/** Coalesces the count-driven refetch across instances, not just within one. */
const bumpGenerationSoon = debounced(bumpGeneration, 1_500);

/** Safety-net cadence while the change feed is delivering. */
const LIVE_SAFETY_NET_MS = 5 * 60_000;
const POLL_MS = 60_000;

let sharedConsumers = 0;
let sharedTimer: ReturnType<typeof setInterval> | null = null;
let stopSharedRemote: (() => void) | null = null;
let stopSharedVisibility: (() => void) | null = null;
let sharedDriveId: string | undefined;

/**
 * Install the shared timer and change-feed listener for the first consumer;
 * tear them down when the last one leaves.
 */
export function attachSharedRefresh(driveId: string | undefined): () => void {
  sharedConsumers++;
  sharedDriveId = driveId;
  if (sharedConsumers === 1) {
    let lastPollAt = Date.now();
    let pendingRemoteRefresh = false;
    sharedTimer = setInterval(() => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      )
        return;
      if (isVaultLive() && Date.now() - lastPollAt < LIVE_SAFETY_NET_MS) return;
      lastPollAt = Date.now();
      bumpGeneration();
    }, POLL_MS);

    // An agent's `docs apply` lands several operations within milliseconds
    // and the indexer rebuilds the projection a beat after the reactor
    // commits, so coalesce and give it that beat. When the tab is hidden,
    // mark dirty instead of firing a ~3.5 MB fetch nobody can see, and catch
    // up once the tab becomes visible again.
    const refetchSoon = debounced(bumpGeneration, 1_500);
    stopSharedRemote = onVaultRemoteChange((change) => {
      if (change.driveId !== sharedDriveId) return;
      if (!projectionAffected(change)) return;
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        pendingRemoteRefresh = true;
        return;
      }
      refetchSoon();
    });

    if (typeof document !== "undefined") {
      const onVisibilityChange = () => {
        if (document.visibilityState !== "visible") return;
        if (!pendingRemoteRefresh) return;
        pendingRemoteRefresh = false;
        lastPollAt = Date.now();
        bumpGeneration();
      };
      document.addEventListener("visibilitychange", onVisibilityChange);
      stopSharedVisibility = () =>
        document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  }
  return () => {
    sharedConsumers = Math.max(0, sharedConsumers - 1);
    if (sharedConsumers > 0) return;
    if (sharedTimer) clearInterval(sharedTimer);
    sharedTimer = null;
    stopSharedRemote?.();
    stopSharedRemote = null;
    stopSharedVisibility?.();
    stopSharedVisibility = null;
    // Nobody listens for changes from here on.
    snapshotGeneration.clear();
  };
}

export function useGraphMetadata(): GraphMetadata {
  const driveId = useSelectedDriveId();
  const fileNodes = useFileNodesInSelectedDrive();
  const [nodes, setNodes] = useState<GraphNodeMetadata[]>(EMPTY_NODES);
  const [edges, setEdges] = useState<GraphEdgeMetadata[]>(EMPTY_EDGES);
  const [allNodes, setAllNodes] = useState<DriveTreeNode[]>(EMPTY_TREE);
  const serverFileNodes: DriveFileNode[] = useMemo(
    () =>
      allNodes
        .filter(
          (n): n is DriveTreeNode & { documentType: string } =>
            n.kind === "file" && !!n.documentType,
        )
        .map((n) => ({
          id: n.id,
          name: n.name,
          documentType: n.documentType,
          parentFolder: n.parentFolder,
        })),
    [allNodes],
  );
  const [settledDrive, setSettledDrive] = useState<string | null>(null);
  const isLoading = !!driveId && settledDrive !== driveId;
  const [error, setError] = useState<Error | null>(null);
  // Shared across every instance — see `attachSharedRefresh` above.
  const generation = useSyncExternalStore(
    subscribeGeneration,
    getGeneration,
    getGeneration,
  );

  // Re-fetch trigger: drive changed OR explicit refetch requested.
  // We deliberately do NOT key on fileNodes.length — it changes rapidly
  // during drive init / bulk import (e.g., 348 notes landing one-by-one)
  // and the per-change cancel-and-restart prevents any fetch from
  // resolving. Instead the count-driven refetch is debounced below.
  const driveFingerprint = useMemo(
    () => `${driveId ?? ""}:${generation}`,
    [driveId, generation],
  );

  // The 60 s safety-net poll and the change-feed subscription are shared by
  // every instance, so a refresh happens once rather than once per instance.
  useEffect(() => attachSharedRefresh(driveId), [driveId]);

  // Debounced count-driven refetch: when fileNodes.length changes (new
  // docs landed), bump the refetch key after 1.5s of stability.
  const fileCount = fileNodes?.length ?? 0;
  const lastSeenCountRef = useRef<number>(-1);
  useEffect(() => {
    if (fileCount === lastSeenCountRef.current) return;
    const prev = lastSeenCountRef.current;
    lastSeenCountRef.current = fileCount;
    // Skip the very first observation (the initial main-effect fetch
    // already covers it). Only schedule a refetch on subsequent file
    // count changes.
    if (prev === -1) return;
    // Shared debounce: all three instances observe the same count change
    // in the same commit, and one bump is enough for all of them.
    bumpGenerationSoon();
  }, [fileCount]);

  // Paint a warm snapshot before the fetch. A refresh of a settled drive
  // keeps both successful legs visible while the next result is pending.
  const [previous, setPrevious] = useState<string | null>(null);
  if (previous !== driveFingerprint) {
    setPrevious(driveFingerprint);
    setError(null);
    if (!driveId || settledDrive !== driveId) {
      const cached = driveId ? memorySnapshots.get(driveId) ?? readSessionSnapshot(driveId) : null;
      setNodes(cached?.nodes ?? EMPTY_NODES);
      setEdges(cached?.edges ?? EMPTY_EDGES);
      setAllNodes(cached?.allNodes ?? EMPTY_TREE);
      setSettledDrive(null);
    }
  }

  useEffect(() => {
    if (!driveId) return;
    let cancelled = false;
    loadGraphSnapshot(driveId, generation)
      .then((outcome) => {
        if (cancelled) return;
        // Apply each leg only if it succeeded, so a transient failure
        // never blanks data that is already on screen.
        if (outcome.graph) {
          setNodes(outcome.graph.nodes);
          setEdges(outcome.graph.edges);
        }
        if (outcome.allNodes) {
          setAllNodes(outcome.allNodes);
        }
        setError(outcome.error);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const e = err instanceof Error ? err : new Error(String(err));
        console.warn("[useGraphMetadata] fetch failed:", e.message);
        setError(e);
      })
      .finally(() => {
        if (cancelled) return;
        setSettledDrive(driveId);
      });

    return () => {
      cancelled = true;
    };
  }, [driveId, driveFingerprint]);

  const nodeMap = useMemo(() => {
    const m = new Map<string, GraphNodeMetadata>();
    for (const n of nodes) m.set(n.documentId, n);
    return m;
  }, [nodes]);

  const refetch = useCallback(() => {
    bumpGeneration();
  }, []);

  return {
    nodes,
    edges,
    nodeMap,
    fileNodes: serverFileNodes,
    allNodes,
    isLoading,
    error,
    refetch,
  };
}
