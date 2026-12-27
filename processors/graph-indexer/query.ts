import type { ExpressionBuilder, Kysely } from "kysely";
import { sql } from "kysely";
import type { DB, GraphNode, GraphEdge } from "./schema.js";
import { ACTIVE_MODEL } from "./embedding-store.js";
import {
  INDEXED_LINK_TYPE_LIST,
  KNOWLEDGE_LINK_TYPE_LIST,
} from "./link-types.js";
import { KNOWLEDGE_NODE_TYPE_LIST } from "./project.js";
import { parseEdgeMetadata, type EdgeConfidence } from "./edge-metadata.js";
import { SOURCE_ROW_VERSION, type TimelineSourceRow } from "./source-timeline.js";
import type { ChangeDigest, ChangeScope } from "./changes.js";
import { loadChangeMaps, loadChanges, loadMapNotes, loadMatchingSources } from "./changes-query.js";
import type { ScopeMap } from "./changes-story.js";

/**
 * `graph_edges` holds only knowledge edges going forward (the processor stopped
 * mirroring the reactor's `child` containment relationships — see
 * `link-types.ts`), but this projection is long-lived: a drive indexed before
 * that change keeps its containment rows until a reindex prunes them. So every
 * query that derives a *knowledge* fact from `graph_edges` filters by link type
 * as well. That makes the fix effective immediately, without waiting on a
 * reindex, and keeps each query honest about what it counts.
 */
function isKnowledgeEdge(eb: ExpressionBuilder<DB, "graph_edges">) {
  return eb("link_type", "in", KNOWLEDGE_LINK_TYPE_LIST);
}

/**
 * Knowledge edges PLUS the derived ones (`INVOLVES`, `PROMOTED_TO`). This is
 * the population for anything that *shows a neighbourhood* — backlinks,
 * forward links, the full edge list, traversal — because a reader looking at
 * a note wants to know a tension involves it. Structural metrics keep using
 * `isKnowledgeEdge`; see `link-types.ts` for why the two must differ.
 */
function isIndexedEdge(eb: ExpressionBuilder<DB, "graph_edges">) {
  return eb("link_type", "in", INDEXED_LINK_TYPE_LIST);
}

/**
 * Nodes that can meaningfully be orphans: notes, MoCs, research claims. A
 * tension or observation has nothing pointing at it by design — it is the
 * pointer — so counting it would report a structural fact as a defect.
 * Legacy rows (null `document_type`) are knowledge by construction; the
 * migration backfills them, but the predicate is null-safe regardless.
 */
function isKnowledgeNode(eb: ExpressionBuilder<DB, "graph_nodes">) {
  return eb.or([
    eb("graph_nodes.document_type", "is", null),
    eb("graph_nodes.document_type", "in", KNOWLEDGE_NODE_TYPE_LIST),
  ]);
}

/**
 * "This node has no incoming knowledge edge" — the orphan predicate, shared by
 * `orphanNodes()` and `stats().orphanCount` so the list and the count can
 * never disagree.
 *
 * NOT EXISTS, not `document_id not in (select target_document_id ...)`: in
 * Postgres, `x NOT IN (subquery)` evaluates to NULL — i.e. matches nothing —
 * the moment the subquery yields a single NULL row. `target_document_id` is
 * NOT NULL today, so the old form was latently rather than actively broken,
 * but a correlated NOT EXISTS is null-safe by construction and doesn't depend
 * on that column constraint holding forever.
 */
function hasNoIncomingKnowledgeEdge(eb: ExpressionBuilder<DB, "graph_nodes">) {
  return eb.not(
    eb.exists(
      eb
        .selectFrom("graph_edges")
        .select(sql<number>`1`.as("one"))
        .whereRef(
          "graph_edges.target_document_id",
          "=",
          "graph_nodes.document_id",
        )
        .where("graph_edges.link_type", "in", KNOWLEDGE_LINK_TYPE_LIST),
    ),
  );
}

/**
 * Reciprocal Rank Fusion smoothing constant. Exported so that consumers
 * which need to present a fused score to humans can convert it back onto a
 * 0..1 scale (see `normalizeFusedScore`) instead of hard-coding 60.
 */
export const RRF_K = 60;

/**
 * Map a raw RRF score onto a 0..1 relevance.
 *
 * An RRF score is an ORDINAL weight, not a similarity: each leg contributes
 * `1 / (RRF_K + rank)`, so with K=60 the best attainable score is
 * `legs / RRF_K` — 0.0333 for two legs. Rendering that raw number as a
 * percentage caps every result at "3%", which is why this conversion must
 * happen anywhere a fused score is shown to a human.
 *
 * `legs` is the number of retrieval legs actually in play (2 for
 * semantic+keyword hybrid, 1 when only one leg ran), so the result reads as
 * "fraction of the best score attainable given the signals available".
 * Monotonic in `score`, therefore it never reorders results.
 */
export function normalizeFusedScore(score: number, legs = 2): number {
  if (!(score > 0) || legs < 1) return 0;
  const max = legs / RRF_K;
  return Math.min(1, score / max);
}

/** A node as the source timeline reads it (see `timelineNodes`). */
export type TimelineNodeRow = Pick<GraphNodeResult, "documentId" | "documentType" | "title" | "status" | "noteType" | "createdAt" | "sourceOrigin"> & {
  addedAt: string | null;
};

export interface GraphNodeResult {
  id: string;
  documentId: string;
  title: string | null;
  description: string | null;
  noteType: string | null;
  status: string | null;
  content: string | null;
  author: string | null;
  sourceOrigin: string | null;
  createdAt: string | null;
  /** When the document entered the vault (header creation time); `createdAt`
   * is when it was written. Null on rows that predate the column. */
  addedAt?: string | null;
  updatedAt: string;
  /** `bai/knowledge-note`, `bai/moc`, `bai/tension`, `bai/observation`,
   * `bai/research-claim`. Null only on rows that predate the column AND
   * were never re-touched — the migration backfills, so in practice set. */
  documentType: string | null;
}

export interface GraphEdgeResult {
  id: string;
  sourceDocumentId: string;
  targetDocumentId: string;
  linkType: string | null;
  targetTitle: string | null;
  updatedAt: string;
  /** The articulation — why this edge exists. Null when never given. */
  reason: string | null;
  /** grounded | established | speculative, when the author said. */
  confidence: EdgeConfidence | null;
  /** The whole metadata object as stored, for anything beyond the two above. */
  metadataJson: string | null;
}

export interface GraphStatsResult {
  /** Every indexed node, all kinds. Kept as the total so existing dashboards
   * that read it keep reading the same thing; the per-kind counts below are
   * what a health check should divide by. */
  nodeCount: number;
  edgeCount: number;
  orphanCount: number;
  noteCount: number;
  mocCount: number;
  claimCount: number;
  tensionCount: number;
  openTensionCount: number;
  observationCount: number;
  scopeCount: number;
  wbsCount: number;
  /**
   * Knowledge edges that carry a `reason` — the articulation test, in data.
   * Divide by `edgeCount` for coverage; the health check reports the gap.
   */
  articulatedEdgeCount: number;
}

export interface ConnectionResult {
  node: GraphNodeResult;
  depth: number;
  viaLinkType: string | null;
}

export interface TopicStatsResult {
  name: string;
  noteCount: number;
}

export interface RelatedByTopicResult {
  node: GraphNodeResult;
  sharedTopics: string[];
  sharedTopicCount: number;
}

export interface HybridSearchResult {
  node: GraphNodeResult;
  score: number;
  matchedBy: string[];
}

export interface OperationRecord {
  id: string;
  documentId: string;
  operationType: string;
  timestamp: string;
  index: number;
  scope: string;
  summary: string | null;
  signerAddress: string | null;
  signerApp: string | null;
  signerKey: string | null;
  signature: string | null;
  /** The action input as JSON text — the diff payload for a history view. */
  inputJson: string | null;
}

/**
 * Discovery excludes what the vault no longer holds as current. An ARCHIVED
 * note stays in the index — its history, backlinks and SUPERSEDES chain are
 * knowledge — but search, topic browsing and semantic neighbours skip it
 * unless the caller asks for archaeology with `includeArchived`.
 */
export type DiscoveryOptions = { includeArchived?: boolean };

function isCurrent(eb: ExpressionBuilder<DB, "graph_nodes">) {
  return eb.or([eb("status", "is", null), eb("status", "!=", "ARCHIVED")]);
}

/** Post-hoc form of `isCurrent`, for results that came from the embedding store. */
export function isCurrentNode(node: { status: string | null } | null | undefined): boolean {
  return !!node && node.status !== "ARCHIVED";
}

function rowToNode(row: GraphNode): GraphNodeResult {
  return {
    id: row.id,
    documentId: row.document_id,
    title: row.title,
    description: row.description,
    noteType: row.note_type,
    status: row.status,
    content: row.content,
    author: row.author,
    sourceOrigin: row.source_origin,
    createdAt: row.created_at,
    addedAt: row.added_at ?? null,
    updatedAt: row.updated_at,
    documentType: row.document_type,
  };
}

function rowToEdge(row: GraphEdge): GraphEdgeResult {
  const metadata = parseEdgeMetadata(row.metadata);
  return {
    id: row.id,
    sourceDocumentId: row.source_document_id,
    targetDocumentId: row.target_document_id,
    linkType: row.link_type,
    targetTitle: row.target_title,
    updatedAt: row.updated_at,
    reason: metadata?.reason ?? null,
    confidence: metadata?.confidence ?? null,
    metadataJson: metadata ? row.metadata : null,
  };
}

function rowToOperation(row: {
  id: string;
  document_id: string;
  operation_type: string;
  timestamp: string;
  index: number;
  scope: string;
  summary: string | null;
  input_json: string | null;
  signer_address: string | null;
  signer_app: string | null;
  signer_key: string | null;
  signature: string | null;
}): OperationRecord {
  return {
    id: row.id,
    documentId: row.document_id,
    operationType: row.operation_type,
    timestamp: row.timestamp,
    index: row.index,
    scope: row.scope,
    summary: row.summary,
    signerAddress: row.signer_address,
    signerApp: row.signer_app,
    signerKey: row.signer_key,
    signature: row.signature,
    inputJson: row.input_json,
  };
}

/**
 * History rows that belong to the graph's own nodes. Sources' operations are
 * recorded too (for the change digest), but the activity views predate that
 * and keep showing notes only. NULL counts as "not a source": rows the
 * migration could not type are old node rows.
 */
function notSourceOperation(eb: ExpressionBuilder<DB, "graph_operations">) {
  return eb.or([
    eb("graph_operations.document_type", "is", null),
    eb("graph_operations.document_type", "!=", "bai/source"),
  ]);
}

/** Everything `createGraphQuery` needs. Read-only by construction. */
export type GraphReadDb = Pick<Kysely<DB>, "selectFrom">;

export function createGraphQuery(db: GraphReadDb) {
  /**
   * Shared by `nodesByDocumentIds`, `triangles`, `bridges`, `relatedByTopic`
   * and the BFS in `connections`, so callers never drift into N+1 loops.
   * Chunked at 1,000 ids to stay well below bind-parameter limits.
   */
  const QUERY_CHUNK = 1000;
  const fetchNodes = async (
    documentIds: string[],
  ): Promise<Map<string, GraphNodeResult>> => {
    const unique = [...new Set(documentIds)];
    if (unique.length === 0) return new Map();
    const out = new Map<string, GraphNodeResult>();
    for (let i = 0; i < unique.length; i += QUERY_CHUNK) {
      const chunk = unique.slice(i, i + QUERY_CHUNK);
      const rows = await db
        .selectFrom("graph_nodes")
        .where("document_id", "in", chunk)
        .selectAll()
        .execute();
      for (const row of rows) out.set(row.document_id, rowToNode(row));
    }
    return out;
  };

  return {
    async allNodes(
      opts: { includeContent?: boolean } = {},
    ): Promise<GraphNodeResult[]> {
      if (opts.includeContent === false) {
        const rows = await db
          .selectFrom("graph_nodes")
          .select([
            "id",
            "document_id",
            "title",
            "description",
            "note_type",
            "status",
            "author",
            "source_origin",
            "created_at",
            "added_at",
            "updated_at",
            "document_type",
          ])
          .execute();
        return rows.map((row) => rowToNode({ ...row, content: null }));
      }
      const rows = await db.selectFrom("graph_nodes").selectAll().execute();
      return rows.map(rowToNode);
    },

    /**
     * Every knowledge edge in the drive. Backs `knowledgeGraphEdges`, which
     * the graph views read — none of them has any use for a drive→document
     * containment row. `knowledgeGraphDebug` remains
     * the unfiltered escape hatch onto the raw table.
     */
    async allEdges(): Promise<GraphEdgeResult[]> {
      const rows = await db
        .selectFrom("graph_edges")
        .where(isIndexedEdge)
        .selectAll()
        .execute();
      return rows.map(rowToEdge);
    },

    /** Every node of one kind — `bai/tension`, `bai/observation`, … */
    async nodesByDocumentType(
      documentType: string,
    ): Promise<GraphNodeResult[]> {
      const rows = await db
        .selectFrom("graph_nodes")
        .where("document_type", "=", documentType)
        .selectAll()
        .execute();
      return rows.map(rowToNode);
    },

    async nodeByDocumentId(
      documentId: string,
    ): Promise<GraphNodeResult | undefined> {
      const row = await db
        .selectFrom("graph_nodes")
        .where("document_id", "=", documentId)
        .selectAll()
        .executeTakeFirst();
      return row ? rowToNode(row) : undefined;
    },

    /**
     * Bulk form of `nodeByDocumentId`, for callers holding a list of ids.
     *
     * Search used to resolve its hits one query at a time: `hybridSearch`
     * issued up to `limit * 2` round trips for the semantic leg alone, which
     * dominated search latency once the embedding matrix was cached
     * one round trip per hit, which dominated search latency.
     */
    async nodesByDocumentIds(
      documentIds: string[],
    ): Promise<Map<string, GraphNodeResult>> {
      return fetchNodes(documentIds);
    },

    async nodesByStatus(status: string): Promise<GraphNodeResult[]> {
      const rows = await db
        .selectFrom("graph_nodes")
        .where("status", "=", status)
        .selectAll()
        .execute();
      return rows.map(rowToNode);
    },

    /**
     * Notes nothing links TO. "Nothing" means no incoming *knowledge* edge:
     * containment doesn't count, otherwise every node in the drive has an
     * incoming edge from the drive and this can only ever return [].
     */
    async orphanNodes(): Promise<GraphNodeResult[]> {
      const rows = await db
        .selectFrom("graph_nodes")
        .selectAll()
        .where(isKnowledgeNode)
        .where(hasNoIncomingKnowledgeEdge)
        .execute();
      return rows.map(rowToNode);
    },

    async stats(): Promise<GraphStatsResult> {
      // Run the three independent aggregates concurrently; total nodeCount is
      // the sum of byKind so we don't scan graph_nodes twice.
      const [edgeCountResult, orphanResult, byKind] = await Promise.all([
        // Knowledge edges only — this number is what `density()` divides and
        // what the health report presents as the vault's link count.
        db
          .selectFrom("graph_edges")
          .where(isKnowledgeEdge)
          .select([
            sql<number>`count(*)`.as("cnt"),
            // A reason is the only metadata key that counts as articulation;
            // the JSON test mirrors `parseEdgeMetadata` closely enough for a
            // count (a blank reason is normalized away before it is stored).
            sql<number>`count(*) filter (where metadata is not null and metadata like '%"reason":%')`.as(
              "articulated",
            ),
          ])
          .executeTakeFirstOrThrow(),
        // Orphans: knowledge nodes no knowledge edge points at.
        db
          .selectFrom("graph_nodes")
          .select(sql<number>`count(*)`.as("cnt"))
          .where(isKnowledgeNode)
          .where(hasNoIncomingKnowledgeEdge)
          .executeTakeFirstOrThrow(),
        // Per-kind counts in one pass. Legacy null rows count as notes, the
        // same way the migration backfills them.
        db
          .selectFrom("graph_nodes")
          .select([
            sql<string>`coalesce(document_type, 'bai/knowledge-note')`.as(
              "kind",
            ),
            sql<number>`count(*)`.as("cnt"),
            sql<number>`count(*) filter (where status = 'OPEN')`.as("open_cnt"),
          ])
          .groupBy(sql`coalesce(document_type, 'bai/knowledge-note')`)
          .execute(),
      ]);
      const count = (kind: string) =>
        Number(byKind.find((r) => r.kind === kind)?.cnt ?? 0);
      const nodeCount = byKind.reduce((sum, r) => sum + Number(r.cnt), 0);

      return {
        nodeCount,
        edgeCount: Number(edgeCountResult.cnt),
        orphanCount: Number(orphanResult.cnt),
        noteCount: count("bai/knowledge-note"),
        mocCount: count("bai/moc"),
        claimCount: count("bai/research-claim"),
        tensionCount: count("bai/tension"),
        openTensionCount: Number(
          byKind.find((r) => r.kind === "bai/tension")?.open_cnt ?? 0,
        ),
        observationCount: count("bai/observation"),
        scopeCount: count("powerhouse/scopeofwork"),
        wbsCount: count("bai/wbs"),
        articulatedEdgeCount: Number(edgeCountResult.articulated),
      };
    },

    async connections(
      documentId: string,
      maxDepth = 2,
    ): Promise<ConnectionResult[]> {
      const results: ConnectionResult[] = [];
      const visited = new Set<string>();
      visited.add(documentId);

      let frontier = [documentId];

      for (let depth = 1; depth <= maxDepth; depth++) {
        if (frontier.length === 0) break;

        // Traverse knowledge links only. A note's own outgoing set never
        // contained containment edges (their source is the drive), so this is
        // consistency rather than a live bug fix — but called with a drive id
        // the unfiltered version walked the entire vault at depth 1.
        const edges = await db
          .selectFrom("graph_edges")
          .where("source_document_id", "in", frontier)
          .where(isIndexedEdge)
          .selectAll()
          .execute();

        // First edge to reach a target wins, in edge order — the rule the
        // old per-edge loop applied. `visited` is marked here rather than
        // after the node lookup, which also preserves its handling of a
        // dangling edge: a target with no node row is consumed by the first
        // edge naming it and never retried.
        const firstReach: { targetId: string; linkType: string | null }[] = [];
        for (const edge of edges) {
          if (visited.has(edge.target_document_id)) continue;
          visited.add(edge.target_document_id);
          firstReach.push({
            targetId: edge.target_document_id,
            linkType: edge.link_type,
          });
        }

        // One node query per LEVEL, not one per edge. The per-edge form made
        // `connections` the slowest read on the surface (a depth-2 walk over
        // a well-connected note issued hundreds of round trips); traversal
        // order is unchanged because the emit loop below still walks
        // `firstReach` in edge order.
        const nodes = await fetchNodes(firstReach.map((r) => r.targetId));

        const nextFrontier: string[] = [];
        for (const reach of firstReach) {
          const node = nodes.get(reach.targetId);
          if (!node) continue;
          results.push({ node, depth, viaLinkType: reach.linkType });
          nextFrontier.push(reach.targetId);
        }

        frontier = nextFrontier;
      }

      return results;
    },

    /**
     * Every indexed edge with one end in `documentIds`, in a single query.
     *
     * This is the neighbourhood primitive: search expands its hits by one hop
     * with it, and doing that per hit would be N round trips for what one
     * `IN (...)` answers. Both directions come back in the same list — the
     * caller tells them apart by which end is in its own id set.
     */
    async edgesTouching(documentIds: string[]): Promise<GraphEdgeResult[]> {
      if (documentIds.length === 0) return [];
      const rows = await db
        .selectFrom("graph_edges")
        .where((eb) =>
          eb.or([
            eb("source_document_id", "in", documentIds),
            eb("target_document_id", "in", documentIds),
          ]),
        )
        .where(isIndexedEdge)
        .selectAll()
        .execute();
      return rows.map(rowToEdge);
    },

    /**
     * Who links to this note. User-visible, and containment made every note
     * show a phantom backlink from the drive with no title.
     */
    async backlinks(documentId: string): Promise<GraphEdgeResult[]> {
      const rows = await db
        .selectFrom("graph_edges")
        .where("target_document_id", "=", documentId)
        .where(isIndexedEdge)
        .selectAll()
        .execute();
      return rows.map(rowToEdge);
    },

    /**
     * Directed graph density over knowledge edges. Must use the same edge
     * population as `stats().edgeCount`, or the two disagree about how
     * connected the same vault is.
     */
    async density(): Promise<number> {
      // Knowledge nodes only: a tension is not a vertex of the knowledge
      // graph, and adding it to the denominator would make the vault look
      // sparser every time someone records a contradiction.
      const nodeCountResult = await db
        .selectFrom("graph_nodes")
        .select(sql<number>`count(*)`.as("cnt"))
        .where(isKnowledgeNode)
        .executeTakeFirstOrThrow();
      const edgeCountResult = await db
        .selectFrom("graph_edges")
        .where(isKnowledgeEdge)
        .select(sql<number>`count(*)`.as("cnt"))
        .executeTakeFirstOrThrow();
      const nodeCount = Number(nodeCountResult.cnt);
      const edgeCount = Number(edgeCountResult.cnt);
      if (nodeCount <= 1) return 0;
      return edgeCount / (nodeCount * (nodeCount - 1));
    },

    async searchNodes(
      query: string,
      limit = 50,
      opts: DiscoveryOptions = {},
    ): Promise<GraphNodeResult[]> {
      const q = `%${query.toLowerCase()}%`;
      const rows = await db
        .selectFrom("graph_nodes")
        .where((eb) =>
          eb.or([
            eb(eb.fn("lower", ["title"]), "like", q),
            eb(eb.fn("lower", ["description"]), "like", q),
          ]),
        )
        .$if(!opts.includeArchived, (qb) => qb.where(isCurrent))
        .selectAll()
        .limit(limit)
        .execute();
      return rows.map(rowToNode);
    },

    /**
     * Number of knowledge edges into (`in`) or out of (`out`) a node — the
     * same population as the orphan predicate, so `in === 0` ⇔ orphan.
     */
    async knowledgeDegree(
      documentId: string,
      direction: "in" | "out",
    ): Promise<number> {
      const column =
        direction === "in" ? "target_document_id" : "source_document_id";
      const row = await db
        .selectFrom("graph_edges")
        .where(column, "=", documentId)
        .where(isKnowledgeEdge)
        .select(sql<number>`count(*)`.as("cnt"))
        .executeTakeFirstOrThrow();
      return Number(row.cnt);
    },

    /** Batched form of `knowledgeDegree`, for per-request GraphQL field batching. */
    async knowledgeDegreesForNodes(
      documentIds: string[],
      direction: "in" | "out",
    ): Promise<Map<string, number>> {
      const unique = [...new Set(documentIds)];
      const out = new Map<string, number>();
      if (unique.length === 0) return out;
      const column =
        direction === "in" ? "target_document_id" : "source_document_id";
      for (let i = 0; i < unique.length; i += QUERY_CHUNK) {
        const chunk = unique.slice(i, i + QUERY_CHUNK);
        const rows = await db
          .selectFrom("graph_edges")
          .where(column, "in", chunk)
          .where(isKnowledgeEdge)
          .select([
            sql<string>`${sql.ref(column)}`.as("doc_id"),
            sql<number>`count(*)`.as("cnt"),
          ])
          .groupBy(column)
          .execute();
        for (const r of rows) out.set(r.doc_id, Number(r.cnt));
      }
      return out;
    },

    /** The mirror of `backlinks` — a note's own outgoing knowledge links. */
    async forwardLinks(documentId: string): Promise<GraphEdgeResult[]> {
      const rows = await db
        .selectFrom("graph_edges")
        .where("source_document_id", "=", documentId)
        .where(isIndexedEdge)
        .selectAll()
        .execute();
      return rows.map(rowToEdge);
    },

    async triangles(limit = 20): Promise<
      Array<{
        a: GraphNodeResult;
        b: GraphNodeResult;
        sharedTarget: GraphNodeResult;
      }>
    > {
      // Find pairs (A,B) that both link to C but A doesn't link to B.
      // Knowledge edges only. Containment made the drive a co-source of every
      // note here; that stayed invisible purely because the drive has no
      // `graph_nodes` row, so `nodeMap.get(drive)` dropped the pair. Filtering
      // makes the intent explicit instead of relying on that accident.
      const [edges, nodeIdRows] = await Promise.all([
        db
          .selectFrom("graph_edges")
          .where(isKnowledgeEdge)
          .select(["source_document_id", "target_document_id"])
          .execute(),
        db.selectFrom("graph_nodes").select("document_id").execute(),
      ]);
      const knownNodeIds = new Set(nodeIdRows.map((n) => n.document_id));

      // Build incoming map: target -> [source1, source2, ...]
      const incoming = new Map<string, string[]>();
      const edgeSet = new Set<string>();
      for (const e of edges) {
        const sources = incoming.get(e.target_document_id) ?? [];
        sources.push(e.source_document_id);
        incoming.set(e.target_document_id, sources);
        edgeSet.add(`${e.source_document_id}->${e.target_document_id}`);
      }

      const triples: Array<{ aId: string; bId: string; targetId: string }> = [];
      const neededIds = new Set<string>();

      for (const [targetId, sources] of incoming) {
        if (sources.length < 2 || !knownNodeIds.has(targetId)) continue;

        for (let i = 0; i < sources.length && triples.length < limit; i++) {
          for (
            let j = i + 1;
            j < sources.length && triples.length < limit;
            j++
          ) {
            const aId = sources[i];
            const bId = sources[j];
            // Check if A->B or B->A exists
            if (
              !edgeSet.has(`${aId}->${bId}`) &&
              !edgeSet.has(`${bId}->${aId}`) &&
              knownNodeIds.has(aId) &&
              knownNodeIds.has(bId)
            ) {
              triples.push({ aId, bId, targetId });
              neededIds.add(aId);
              neededIds.add(bId);
              neededIds.add(targetId);
            }
          }
        }
      }

      if (triples.length === 0) return [];
      const nodeMap = await fetchNodes([...neededIds]);
      const results: Array<{
        a: GraphNodeResult;
        b: GraphNodeResult;
        sharedTarget: GraphNodeResult;
      }> = [];
      for (const { aId, bId, targetId } of triples) {
        const a = nodeMap.get(aId);
        const b = nodeMap.get(bId);
        const sharedTarget = nodeMap.get(targetId);
        if (a && b && sharedTarget) results.push({ a, b, sharedTarget });
      }
      return results;
    },

    /**
     * Articulation points: nodes whose removal would split the knowledge graph
     * into more pieces. These are the notes holding two clusters together.
     *
     * Tarjan's algorithm — ONE depth-first pass, tracking for each node its
     * discovery time and the earliest discovery time reachable from its
     * subtree without going back through its parent (`low`). A node `p` is an
     * articulation point when some child's subtree cannot reach above `p`
     * (`low[child] >= disc[p]`); the DFS root is one only when it has more
     * than one child in the DFS tree.
     *
     * Replaces a "simplified DFS" that re-ran a whole component count once per
     * node to see whether removing it raised the count — correct, but
     * O(V*(V+E)). Over this project's own vault (V=1419, E=4691) the two agree
     * on all 81 articulation points while the single pass runs ~600x faster,
     * which is the difference between a route gated behind an "avoid on large
     * vaults" warning and an ordinary read.
     *
     * Iterative, not recursive: a deep vault would otherwise overflow the call
     * stack, and the recursion depth here is the length of a DFS path through
     * the graph, not a small constant.
     */
    async bridges(): Promise<GraphNodeResult[]> {
      // Knowledge edges only: containment joins every node to the drive, so
      // the graph is trivially one component whose sole articulation point is
      // the drive — the analysis returns nothing about the knowledge itself.
      const edges = await db
        .selectFrom("graph_edges")
        .where(isKnowledgeEdge)
        .select(["source_document_id", "target_document_id"])
        .execute();

      // Undirected adjacency. A Set also collapses parallel edges, which lets
      // the "skip the edge back to my parent" rule below be a single check.
      const adj = new Map<string, Set<string>>();
      const link = (a: string, b: string) => {
        const set = adj.get(a);
        if (set) set.add(b);
        else adj.set(a, new Set([b]));
      };
      for (const edge of edges) {
        if (edge.source_document_id === edge.target_document_id) {
          // A self-loop cannot disconnect anything, and left in the adjacency
          // it would make a node its own DFS child.
          if (!adj.has(edge.source_document_id))
            adj.set(edge.source_document_id, new Set());
          continue;
        }
        link(edge.source_document_id, edge.target_document_id);
        link(edge.target_document_id, edge.source_document_id);
      }

      const allNodes = [...adj.keys()];
      if (allNodes.length <= 2) return [];

      const disc = new Map<string, number>();
      const low = new Map<string, number>();
      const articulation = new Set<string>();
      let timer = 0;

      interface Frame {
        node: string;
        parent: string | null;
        neighbours: Iterator<string>;
      }

      for (const root of allNodes) {
        if (disc.has(root)) continue;

        disc.set(root, timer);
        low.set(root, timer);
        timer++;
        let rootChildren = 0;
        const stack: Frame[] = [
          {
            node: root,
            parent: null,
            neighbours: (adj.get(root) ?? new Set<string>()).values(),
          },
        ];

        while (stack.length > 0) {
          const frame = stack[stack.length - 1];
          const step = frame.neighbours.next();

          if (!step.done) {
            const neighbour = step.value;
            // The tree edge back to our own parent is not a back edge.
            if (neighbour === frame.parent) continue;
            if (!disc.has(neighbour)) {
              if (frame.node === root) rootChildren++;
              disc.set(neighbour, timer);
              low.set(neighbour, timer);
              timer++;
              stack.push({
                node: neighbour,
                parent: frame.node,
                neighbours: (adj.get(neighbour) ?? new Set<string>()).values(),
              });
            } else {
              // Back edge: this subtree can reach as high as `neighbour`.
              low.set(
                frame.node,
                Math.min(low.get(frame.node)!, disc.get(neighbour)!),
              );
            }
            continue;
          }

          // Subtree finished — fold its reach into the parent, and decide
          // whether the parent is what was holding it on.
          stack.pop();
          const parentFrame = stack[stack.length - 1];
          if (!parentFrame) continue;
          const parent = parentFrame.node;
          low.set(parent, Math.min(low.get(parent)!, low.get(frame.node)!));
          if (parent !== root && low.get(frame.node)! >= disc.get(parent)!) {
            articulation.add(parent);
          }
        }

        if (rootChildren > 1) articulation.add(root);
      }

      if (articulation.size === 0) return [];
      const nodeMap = await fetchNodes([...articulation]);
      const bridgeNodes: GraphNodeResult[] = [];
      // Emit in `allNodes` order so the result is stable across calls.
      for (const nodeId of allNodes) {
        if (!articulation.has(nodeId)) continue;
        const node = nodeMap.get(nodeId);
        if (node) bridgeNodes.push(node);
      }
      return bridgeNodes;
    },

    // --- Phase 1: topics, content, provenance queries ---

    async topicStats(): Promise<TopicStatsResult[]> {
      const rows = await db
        .selectFrom("graph_topics")
        .select(["name"])
        .select(sql<number>`count(*)`.as("note_count"))
        .groupBy("name")
        .orderBy(sql`count(*)`, "desc")
        .execute();
      return rows.map((r) => ({
        name: r.name,
        noteCount: Number(r.note_count),
      }));
    },

    /** Every node with the columns the source timeline reads — not its content, which would multiply the payload. */
    async timelineNodes(): Promise<TimelineNodeRow[]> {
      const rows = await db
        .selectFrom("graph_nodes")
        .select(["document_id", "document_type", "title", "status", "note_type", "added_at", "created_at", "source_origin"])
        // A fixed order, so ties in the timeline never depend on how the database returned rows.
        .orderBy("document_id")
        .execute();
      return rows.map((r) => ({
        documentId: r.document_id,
        documentType: r.document_type,
        title: r.title,
        status: r.status,
        noteType: r.note_type,
        addedAt: r.added_at ?? null,
        createdAt: r.created_at,
        sourceOrigin: r.source_origin,
      }));
    },

    /** The source timeline's row per source document (`graph_sources`), by document id. */
    async timelineSources(): Promise<Map<string, TimelineSourceRow>> {
      const rows = await db.selectFrom("graph_sources").select(["document_id", "row_json", "version"]).execute();
      const out = new Map<string, TimelineSourceRow>();
      for (const r of rows) {
        // A row of an older shape is read again from its document.
        if (r.version !== SOURCE_ROW_VERSION) continue;
        try {
          out.set(r.document_id, JSON.parse(r.row_json) as TimelineSourceRow);
        } catch {
          // An unreadable row is read again from its document.
        }
      }
      return out;
    },

    /** Every node's topic names in one query, for views that need them all. */
    async topicsByDocument(): Promise<Map<string, string[]>> {
      const rows = await db.selectFrom("graph_topics").select(["document_id", "name"]).execute();
      const out = new Map<string, string[]>();
      for (const r of rows) {
        const list = out.get(r.document_id) ?? [];
        list.push(r.name);
        out.set(r.document_id, list);
      }
      return out;
    },

    async topicsForNode(documentId: string): Promise<string[]> {
      const rows = await db
        .selectFrom("graph_topics")
        .where("document_id", "=", documentId)
        .select("name")
        .execute();
      return rows.map((r) => r.name);
    },

    /** Batched form of `topicsForNode`, for per-request GraphQL field batching. */
    async topicsForNodes(
      documentIds: string[],
    ): Promise<Map<string, string[]>> {
      const unique = [...new Set(documentIds)];
      const out = new Map<string, string[]>();
      if (unique.length === 0) return out;
      for (let i = 0; i < unique.length; i += QUERY_CHUNK) {
        const chunk = unique.slice(i, i + QUERY_CHUNK);
        const rows = await db
          .selectFrom("graph_topics")
          .where("document_id", "in", chunk)
          .select(["document_id", "name"])
          .execute();
        for (const r of rows) {
          const list = out.get(r.document_id);
          if (list) list.push(r.name);
          else out.set(r.document_id, [r.name]);
        }
      }
      return out;
    },

    async nodesByTopic(
      topic: string,
      opts: DiscoveryOptions = {},
    ): Promise<GraphNodeResult[]> {
      const rows = await db
        .selectFrom("graph_nodes")
        .innerJoin(
          "graph_topics",
          "graph_nodes.document_id",
          "graph_topics.document_id",
        )
        .where("graph_topics.name", "=", topic)
        .$if(!opts.includeArchived, (qb) =>
          qb.where((eb) =>
            eb.or([
              eb("graph_nodes.status", "is", null),
              eb("graph_nodes.status", "!=", "ARCHIVED"),
            ]),
          ),
        )
        .selectAll("graph_nodes")
        .execute();
      return rows.map(rowToNode);
    },

    async relatedByTopic(
      documentId: string,
      limit = 10,
      opts: DiscoveryOptions = {},
    ): Promise<RelatedByTopicResult[]> {
      // Get topics of the source document
      const sourceTopics = await db
        .selectFrom("graph_topics")
        .where("document_id", "=", documentId)
        .select("name")
        .execute();

      if (sourceTopics.length === 0) return [];

      const topicNames = sourceTopics.map((t) => t.name);

      // Find other documents sharing those topics, filtering out archived
      // (and missing) nodes before slicing so we fetch only the winning rows.
      const rows = await db
        .selectFrom("graph_topics")
        .innerJoin(
          "graph_nodes",
          "graph_nodes.document_id",
          "graph_topics.document_id",
        )
        .where("graph_topics.document_id", "!=", documentId)
        .where("graph_topics.name", "in", topicNames)
        .$if(!opts.includeArchived, (qb) =>
          qb.where((eb) =>
            eb.or([
              eb("graph_nodes.status", "is", null),
              eb("graph_nodes.status", "!=", "ARCHIVED"),
            ]),
          ),
        )
        .select([
          "graph_topics.document_id as document_id",
          "graph_topics.name as name",
        ])
        .execute();

      // Group by document_id
      const docTopics = new Map<string, string[]>();
      for (const row of rows) {
        const existing = docTopics.get(row.document_id) ?? [];
        existing.push(row.name);
        docTopics.set(row.document_id, existing);
      }

      // Sort by shared topic count descending
      const sorted = [...docTopics.entries()]
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, limit);

      if (sorted.length === 0) return [];
      const nodeMap = await fetchNodes(sorted.map(([docId]) => docId));
      const results: RelatedByTopicResult[] = [];
      for (const [docId, shared] of sorted) {
        const node = nodeMap.get(docId);
        if (node) {
          results.push({
            node,
            sharedTopics: shared,
            sharedTopicCount: shared.length,
          });
        }
      }

      return results;
    },

    /**
     * Keyword search over title/description/content, ranked by WHERE the
     * match landed: title beats description beats body.
     *
     * The ordering is not cosmetic. This is the keyword leg of
     * `hybridSearch`, which converts row position into an RRF weight, so an
     * unordered result set feeds *arbitrary* relevance into the fusion: a
     * note merely mentioning the term in its body could take rank 0 (the
     * single largest RRF contribution) while a note with the term in its
     * title fell outside the `limit` window and scored nothing at all.
     * `updated_at` breaks ties so paging is deterministic.
     */
    async fullSearch(
      query: string,
      limit = 50,
      opts: DiscoveryOptions = {},
    ): Promise<GraphNodeResult[]> {
      const q = `%${query.toLowerCase()}%`;
      const rows = await db
        .selectFrom("graph_nodes")
        .where((eb) =>
          eb.or([
            eb(eb.fn("lower", ["title"]), "like", q),
            eb(eb.fn("lower", ["description"]), "like", q),
            eb(eb.fn("lower", ["content"]), "like", q),
          ]),
        )
        .$if(!opts.includeArchived, (qb) => qb.where(isCurrent))
        .selectAll()
        .orderBy(
          sql`case
                when lower(title) like ${q} then 0
                when lower(description) like ${q} then 1
                else 2
              end`,
        )
        .orderBy("updated_at", "desc")
        .limit(limit)
        .execute();
      return rows.map(rowToNode);
    },

    async nodesByAuthor(author: string): Promise<GraphNodeResult[]> {
      const rows = await db
        .selectFrom("graph_nodes")
        .where("author", "=", author)
        .selectAll()
        .execute();
      return rows.map(rowToNode);
    },

    async nodesByOrigin(origin: string): Promise<GraphNodeResult[]> {
      const rows = await db
        .selectFrom("graph_nodes")
        .where("source_origin", "=", origin)
        .selectAll()
        .execute();
      return rows.map(rowToNode);
    },

    /**
     * The most recently EDITED nodes — the mirror of `staleNodes`, which
     * selects on the same column.
     *
     * `created_at` would be the wrong column twice over: it is the creation
     * time, not the last edit, and the projection leaves it null for MoCs,
     * scopes and work breakdowns (their state carries no creation stamp), so
     * ordering by it put those kinds in an arbitrary place — Postgres sorts
     * NULLs first under DESC — and `since` dropped them entirely, because
     * `null > <date>` is never true. `updated_at` is non-null by schema and
     * carries the document's own modification time.
     */
    async recentNodes(limit = 20, since?: string): Promise<GraphNodeResult[]> {
      let query = db
        .selectFrom("graph_nodes")
        .selectAll()
        // A stable tiebreak: two documents edited in the same millisecond
        // must not swap places between calls.
        .orderBy("updated_at", "desc")
        .orderBy("document_id", "asc")
        .limit(limit);

      if (since) {
        query = query.where("updated_at", ">", since);
      }

      const rows = await query.execute();
      return rows.map(rowToNode);
    },

    /**
     * Hybrid search: run keyword + semantic in parallel, merge via
     * Reciprocal Rank Fusion (RRF). semanticResults must be pre-fetched
     * from the embedding store by the caller.
     */

    // ---- Operation history queries ----

    /**
     * What changed in a window — the change digest (see `changes.ts`,
     * `changes-query.ts`). `scope.q` must be resolved to `documentIds` by the
     * caller.
     */
    async changes(
      window: { since: string; until: string },
      scope: ChangeScope,
      opts: { limit?: number; cursor?: string | null; sourceFolders?: ReadonlyMap<string, string> } = {},
    ): Promise<ChangeDigest> {
      return loadChanges(db, window, scope, opts);
    },

    /** The hub's areas and the maps below them, for a `q` scope to name a map. */
    async changeMaps(): Promise<ScopeMap[]> {
      return loadChangeMaps(db);
    },

    /** Each map's notes through its subtree, for a `q` scope's note-hit concentration (Addendum C1c). */
    async changeMapNotes(mapIds: string[]): Promise<Map<string, Set<string>>> {
      return loadMapNotes(db, mapIds);
    },

    /** The sources a `source` scope matches: title, provenance URL or folder path (Addendum C1b). */
    async changeSources(match: string, sourceFolders: ReadonlyMap<string, string>): Promise<string[]> {
      return loadMatchingSources(db, match, sourceFolders);
    },

    async history(documentId: string, limit = 50): Promise<OperationRecord[]> {
      const rows = await db
        .selectFrom("graph_operations")
        .where("document_id", "=", documentId)
        .orderBy("timestamp", "desc")
        .orderBy("index", "desc")
        .selectAll()
        .limit(limit)
        .execute();
      return rows.map(rowToOperation);
    },

    async activity(limit = 50, since?: string): Promise<OperationRecord[]> {
      let query = db
        .selectFrom("graph_operations")
        .where(notSourceOperation)
        .orderBy("timestamp", "desc")
        .orderBy("index", "desc")
        .selectAll()
        .limit(limit);

      if (since) {
        query = query.where("timestamp", ">", since);
      }

      const rows = await query.execute();
      return rows.map(rowToOperation);
    },

    async activityByType(
      operationType: string,
      limit = 50,
    ): Promise<OperationRecord[]> {
      const rows = await db
        .selectFrom("graph_operations")
        .where("operation_type", "=", operationType)
        .where(notSourceOperation)
        .orderBy("timestamp", "desc")
        .selectAll()
        .limit(limit)
        .execute();
      return rows.map(rowToOperation);
    },

    async staleNodes(since: string, limit = 50): Promise<GraphNodeResult[]> {
      // Nodes with no operations after `since` but that have neighbors
      // who DO have operations after `since`
      const staleRows = await db
        .selectFrom("graph_nodes")
        .where(
          "document_id",
          "not in",
          db
            .selectFrom("graph_operations")
            .where("timestamp", ">", since)
            .where(notSourceOperation)
            .select("document_id"),
        )
        .where("updated_at", "<", since)
        .selectAll()
        .limit(limit)
        .execute();
      return staleRows.map(rowToNode);
    },

    /**
     * Document IDs in graph_nodes with no stored embedding for the ACTIVE
     * model. A stale-model row counts as missing — model swaps re-embed
     * incrementally. Now a health probe: the processor self-backfills on
     * boot, so a non-empty result here means the backfill is still running
     * (or a note failed to embed), not that a client needs to act.
     */
    async documentIdsWithoutEmbeddings(): Promise<string[]> {
      const rows = await db
        .selectFrom("graph_nodes")
        .leftJoin(
          "note_embeddings",
          "note_embeddings.document_id",
          "graph_nodes.document_id",
        )
        .where((eb) =>
          eb.or([
            eb("note_embeddings.document_id", "is", null),
            eb("note_embeddings.model", "!=", ACTIVE_MODEL),
          ]),
        )
        .select("graph_nodes.document_id as document_id")
        .execute();
      return rows.map((r) => r.document_id);
    },
  };
}
