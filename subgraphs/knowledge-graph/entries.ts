/**
 * The schema entries of the knowledge-graph subgraph: every root field and
 * computed field with its arguments and type, declared with the `ph` builders.
 *
 * Two hosts build the subgraph from these entries. The Switchboard serves
 * them through `KnowledgeGraphSubgraph.getSchema` (index.ts); the in-page
 * vault compiles them itself (browser/knowledge-graph.ts). Nothing imported
 * here at runtime may be server-only: `@powerhousedao/reactor-api` appears as
 * types alone.
 *
 * No resolver is written here. Each entry hands its call to the resolver map
 * in resolvers.ts, which holds the one implementation and, for every Query
 * and Mutation field, the drive guard (`withDriveGuards`). An entry that
 * resolved by itself would run without that guard.
 */
import type {
  BaseSubgraph,
  Context,
  SchemaBuilder,
  SubgraphSchemaEntry,
} from "@powerhousedao/reactor-api";
import {
  compileSubgraph,
  createSubgraphEntryBuilders,
  ph,
  projectSubgraphGraphQL,
} from "document-model";
import type { DocumentNode, GraphQLResolveInfo } from "graphql";
import { getResolvers } from "./resolvers.js";
import {
  ConnectionResult,
  GraphDebugInfo,
  GraphNeighbour,
  GraphStats,
  GraphVia,
  HybridResult,
  KnowledgeGraphChangeCount,
  KnowledgeGraphChangeDigest,
  KnowledgeGraphChangeEvent,
  KnowledgeGraphEdge,
  KnowledgeGraphNode,
  KnowledgeGraphSourceRow,
  KnowledgeGraphSourceTimeline,
  OperationRecord,
  ReindexResult,
  RelatedNode,
  SearchMode,
  SemanticResult,
  SourceHistoryBackfill,
  TopicInfo,
  Triangle,
} from "./schema.js";

type MapResolver = (
  parent: unknown,
  args: unknown,
  request: unknown,
  info: unknown,
) => unknown;
type ResolverMap = Record<string, Record<string, MapResolver | undefined> | undefined>;

/** One resolver map per subgraph instance: getResolvers closes over it. */
const maps = new WeakMap<object, ResolverMap>();

function mapOf(subgraph: BaseSubgraph): ResolverMap {
  let map = maps.get(subgraph);
  if (map === undefined) {
    map = getResolvers(subgraph) as ResolverMap;
    maps.set(subgraph, map);
  }
  return map;
}

type Call = {
  parent: unknown;
  args: unknown;
  request: unknown;
  info: unknown;
  subgraph: BaseSubgraph;
};

/**
 * The entry's resolver: the function the map holds for `Type.field`, called
 * with the (parent, args, context, info) a resolver map receives.
 *
 * Typed `any` on its result because the map is untyped
 * (`Record<string, unknown>`), as it was under the legacy subgraph; tsc does
 * not check a resolver's result against the entry's type here.
 */
function resolver(typeName: string, fieldName: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return ({ parent, args, request, info, subgraph }: Call): any => {
    const resolve = mapOf(subgraph)[typeName]?.[fieldName];
    if (resolve === undefined) {
      throw new Error(`No resolver for ${typeName}.${fieldName}`);
    }
    return resolve(parent, args, request, info);
  };
}

/** The coordinates the entries below resolve, for the test that checks the map covers them. */
export const RESOLVED_COORDINATES: readonly string[] = [
  "Query.knowledgeGraphNodes",
  "Query.knowledgeGraphEdges",
  "Query.knowledgeGraphSourceTimeline",
  "Query.knowledgeGraphSources",
  "Query.knowledgeGraphStats",
  "Query.knowledgeGraphNodeByDocumentId",
  "Query.knowledgeGraphOrphans",
  "Query.knowledgeGraphConnections",
  "Query.knowledgeGraphNodesByStatus",
  "Query.knowledgeGraphNodesByType",
  "Query.knowledgeGraphBacklinks",
  "Query.knowledgeGraphDensity",
  "Query.knowledgeGraphSearch",
  "Query.knowledgeGraphTriangles",
  "Query.knowledgeGraphBridges",
  "Query.knowledgeGraphForwardLinks",
  "Query.knowledgeGraphTopics",
  "Query.knowledgeGraphByTopic",
  "Query.knowledgeGraphRelatedByTopic",
  "Query.knowledgeGraphFullSearch",
  "Query.knowledgeGraphByAuthor",
  "Query.knowledgeGraphByOrigin",
  "Query.knowledgeGraphRecent",
  "Query.knowledgeGraphSimilar",
  "Query.knowledgeGraphSearchByEmbedding",
  "Query.knowledgeGraphSemanticSearch",
  "Query.knowledgeGraphMissingEmbeddings",
  "Query.knowledgeGraphHistory",
  "Query.knowledgeGraphActivity",
  "Query.knowledgeGraphActivityByType",
  "Query.knowledgeGraphStale",
  "Query.knowledgeGraphChanges",
  "Query.knowledgeGraphDebug",
  "Mutation.knowledgeGraphReindex",
  "Mutation.knowledgeGraphBackfillSourceHistory",
  "KnowledgeGraphNode.topics",
  "KnowledgeGraphNode.inDegree",
  "KnowledgeGraphNode.outDegree",
  "SemanticResult.related",
  "SemanticResult.linkedHits",
  "KnowledgeGraphChangeEvent.folded",
];

export function knowledgeGraphEntries<TSubgraph extends BaseSubgraph>(
  schema: SchemaBuilder<TSubgraph>,
): readonly SubgraphSchemaEntry<TSubgraph>[] {
  return [
    schema.query("knowledgeGraphNodes", {
      args: { driveId: ph.ID({ required: true }) },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphNodes"),
    }),
    schema.query("knowledgeGraphEdges", {
      args: { driveId: ph.ID({ required: true }) },
      type: ph.list(ph.ref(KnowledgeGraphEdge, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphEdges"),
    }),
    schema.query("knowledgeGraphSourceTimeline", {
      description:
        "The source timeline: every addition (a file's folder, a paste, a\nworkflow's burst, an agent's session) with when it arrived and what it\nbecame, plus each note's and topic's arrival. Sources are read from the\nreactor; notes, topics and links from the index.",
      args: { driveId: ph.ID({ required: true }) },
      type: ph.ref(KnowledgeGraphSourceTimeline, { required: true }),
      resolve: resolver("Query", "knowledgeGraphSourceTimeline"),
    }),
    schema.query("knowledgeGraphSources", {
      description:
        "Every source of the vault as a list row, in one answer: read from the\nindex's kept rows, so the Sources view paints at once instead of reading\neach source document. Sources the index has no current row for are read\nonce and kept.",
      args: { driveId: ph.ID({ required: true }) },
      type: ph.list(ph.ref(KnowledgeGraphSourceRow, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphSources"),
    }),
    schema.query("knowledgeGraphStats", {
      args: { driveId: ph.ID({ required: true }) },
      type: ph.ref(GraphStats, { required: true }),
      resolve: resolver("Query", "knowledgeGraphStats"),
    }),
    schema.query("knowledgeGraphNodeByDocumentId", {
      args: {
        driveId: ph.ID({ required: true }),
        documentId: ph.String({ required: true }),
      },
      type: ph.ref(KnowledgeGraphNode),
      resolve: resolver("Query", "knowledgeGraphNodeByDocumentId"),
    }),
    schema.query("knowledgeGraphOrphans", {
      args: { driveId: ph.ID({ required: true }) },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphOrphans"),
    }),
    schema.query("knowledgeGraphConnections", {
      args: {
        driveId: ph.ID({ required: true }),
        documentId: ph.String({ required: true }),
        depth: ph.Int(),
      },
      type: ph.list(ph.ref(ConnectionResult, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphConnections"),
    }),
    schema.query("knowledgeGraphNodesByStatus", {
      args: {
        driveId: ph.ID({ required: true }),
        status: ph.String({ required: true }),
      },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphNodesByStatus"),
    }),
    schema.query("knowledgeGraphNodesByType", {
      description: 'Every node of one document type, e.g. "bai/tension".',
      args: {
        driveId: ph.ID({ required: true }),
        documentType: ph.String({ required: true }),
      },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphNodesByType"),
    }),
    schema.query("knowledgeGraphBacklinks", {
      args: {
        driveId: ph.ID({ required: true }),
        documentId: ph.String({ required: true }),
      },
      type: ph.list(ph.ref(KnowledgeGraphEdge, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphBacklinks"),
    }),
    schema.query("knowledgeGraphDensity", {
      args: { driveId: ph.ID({ required: true }) },
      type: ph.Float({ required: true }),
      resolve: resolver("Query", "knowledgeGraphDensity"),
    }),
    schema.query("knowledgeGraphSearch", {
      description:
        "Keyword search on title + description. ARCHIVED notes are excluded —\nthey are no longer held as current — unless includeArchived is true.",
      args: {
        driveId: ph.ID({ required: true }),
        query: ph.String({ required: true }),
        limit: ph.Int(),
        includeArchived: ph.Boolean(),
      },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphSearch"),
    }),
    schema.query("knowledgeGraphTriangles", {
      args: { driveId: ph.ID({ required: true }), limit: ph.Int() },
      type: ph.list(ph.ref(Triangle, { required: true }), { required: true }),
      resolve: resolver("Query", "knowledgeGraphTriangles"),
    }),
    schema.query("knowledgeGraphBridges", {
      args: { driveId: ph.ID({ required: true }) },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphBridges"),
    }),
    schema.query("knowledgeGraphForwardLinks", {
      args: {
        driveId: ph.ID({ required: true }),
        documentId: ph.String({ required: true }),
      },
      type: ph.list(ph.ref(KnowledgeGraphEdge, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphForwardLinks"),
    }),
    schema.query("knowledgeGraphTopics", {
      args: { driveId: ph.ID({ required: true }) },
      type: ph.list(ph.ref(TopicInfo, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphTopics"),
    }),
    schema.query("knowledgeGraphByTopic", {
      args: {
        driveId: ph.ID({ required: true }),
        topic: ph.String({ required: true }),
        includeArchived: ph.Boolean(),
      },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphByTopic"),
    }),
    schema.query("knowledgeGraphRelatedByTopic", {
      args: {
        driveId: ph.ID({ required: true }),
        documentId: ph.String({ required: true }),
        limit: ph.Int(),
        includeArchived: ph.Boolean(),
      },
      type: ph.list(ph.ref(RelatedNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphRelatedByTopic"),
    }),
    schema.query("knowledgeGraphFullSearch", {
      args: {
        driveId: ph.ID({ required: true }),
        query: ph.String({ required: true }),
        limit: ph.Int(),
        includeArchived: ph.Boolean(),
      },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphFullSearch"),
    }),
    schema.query("knowledgeGraphByAuthor", {
      args: {
        driveId: ph.ID({ required: true }),
        author: ph.String({ required: true }),
      },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphByAuthor"),
    }),
    schema.query("knowledgeGraphByOrigin", {
      args: {
        driveId: ph.ID({ required: true }),
        origin: ph.String({ required: true }),
      },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphByOrigin"),
    }),
    schema.query("knowledgeGraphRecent", {
      description:
        "The most recently edited nodes, newest first. 'since' is an ISO instant\nand filters on the same edit time, so a note created long ago but\nchanged today is included. The mirror of knowledgeGraphStale.",
      args: {
        driveId: ph.ID({ required: true }),
        limit: ph.Int(),
        since: ph.String(),
      },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphRecent"),
    }),
    schema.query("knowledgeGraphSimilar", {
      args: {
        driveId: ph.ID({ required: true }),
        documentId: ph.String({ required: true }),
        limit: ph.Int(),
        includeArchived: ph.Boolean(),
      },
      type: ph.list(ph.ref(SemanticResult, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphSimilar"),
    }),
    schema.query("knowledgeGraphSearchByEmbedding", {
      args: {
        driveId: ph.ID({ required: true }),
        query: ph.String({ required: true }),
        embedding: ph.list(ph.Float({ required: true }), { required: true }),
        mode: ph.ref(SearchMode, { required: true }),
        limit: ph.Int(),
        includeArchived: ph.Boolean(),
      },
      type: ph.list(ph.ref(SemanticResult, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphSearchByEmbedding"),
    }),
    schema.query("knowledgeGraphSemanticSearch", {
      description:
        "Semantic search from plain query text — the query is embedded\nSERVER-side, so clients never need the model. Falls back to keyword\nfullSearch transparently when the embedder or embeddings are unavailable,\nso it is always safe to call.\n\nSelect 'related' on the result to get each hit's neighbourhood in the\nsame round trip. A flat hit list hides most of what the vault knows\nabout a question: the notes that match are a small fraction of the\nnotes connected to them.",
      args: {
        driveId: ph.ID({ required: true }),
        query: ph.String({ required: true }),
        mode: ph.ref(SearchMode),
        limit: ph.Int(),
        includeArchived: ph.Boolean(),
      },
      type: ph.list(ph.ref(SemanticResult, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphSemanticSearch"),
    }),
    schema.query("knowledgeGraphMissingEmbeddings", {
      args: { driveId: ph.ID({ required: true }) },
      type: ph.list(ph.ID({ required: true }), { required: true }),
      resolve: resolver("Query", "knowledgeGraphMissingEmbeddings"),
    }),
    schema.query("knowledgeGraphHistory", {
      args: {
        driveId: ph.ID({ required: true }),
        documentId: ph.String({ required: true }),
        limit: ph.Int(),
      },
      type: ph.list(ph.ref(OperationRecord, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphHistory"),
    }),
    schema.query("knowledgeGraphActivity", {
      args: {
        driveId: ph.ID({ required: true }),
        limit: ph.Int(),
        since: ph.String(),
      },
      type: ph.list(ph.ref(OperationRecord, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphActivity"),
    }),
    schema.query("knowledgeGraphActivityByType", {
      args: {
        driveId: ph.ID({ required: true }),
        operationType: ph.String({ required: true }),
        limit: ph.Int(),
      },
      type: ph.list(ph.ref(OperationRecord, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphActivityByType"),
    }),
    schema.query("knowledgeGraphStale", {
      args: {
        driveId: ph.ID({ required: true }),
        since: ph.String({ required: true }),
        limit: ph.Int(),
      },
      type: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
        required: true,
      }),
      resolve: resolver("Query", "knowledgeGraphStale"),
    }),
    schema.query("knowledgeGraphChanges", {
      description:
        "What changed in the drive between since and until (ISO dates, UTC; a\ndate-only until covers that whole day; until defaults to now): totals,\nthen groups by map (or topic) with up to five highlights each — the\nexecutive summary. Give a scope (moc, topic, q, areas, source,\ndocumentIds) to also get the events, paged by limit and cursor. areas:\nmap ids or exact titles — the union of their subtrees (unknown names are\nreported in scope.resolved.unknown). source: text a source's title,\nprovenance URL or folder path contains — those sources and the notes\nderived from them. q: the hub or drive name means the whole vault; else\nthe areas holding at least 10% of its top 200 semantic note hits, two\nof them among the top 25 (one map below them when it holds 60% of\nthose), else its top 25 hits plus\ntheir one-hop neighbours. Readers of the drive may ask.",
      args: {
        driveId: ph.ID({ required: true }),
        since: ph.String({ required: true }),
        until: ph.String(),
        moc: ph.String(),
        topic: ph.String(),
        q: ph.String(),
        areas: ph.list(ph.String({ required: true })),
        source: ph.String(),
        documentIds: ph.list(ph.String({ required: true })),
        types: ph.list(ph.String({ required: true })),
        limit: ph.Int(),
        cursor: ph.String(),
      },
      type: ph.ref(KnowledgeGraphChangeDigest, { required: true }),
      resolve: resolver("Query", "knowledgeGraphChanges"),
    }),
    schema.query("knowledgeGraphDebug", {
      description: "Debug: raw processor DB tables",
      args: { driveId: ph.ID({ required: true }) },
      type: ph.ref(GraphDebugInfo, { required: true }),
      resolve: resolver("Query", "knowledgeGraphDebug"),
    }),
    schema.mutation("knowledgeGraphReindex", {
      description:
        "Backfill the graph index by reading every indexed document in the drive\n(knowledge notes, MoCs, research claims, tensions, observations). Use when\nthe processor missed historical operations.",
      args: { driveId: ph.ID({ required: true }) },
      type: ph.ref(ReindexResult, { required: true }),
      resolve: resolver("Mutation", "knowledgeGraphReindex"),
    }),
    schema.mutation("knowledgeGraphBackfillSourceHistory", {
      description:
        "Record the drive's source operations (ingestions, status changes,\nextracted claims) in the operation history, read from each source's\nlog. With all: true, also every global operation of every indexed\ndocument — an index recorded before change history lost each document's\nfirst operations, so its change digest misses their baselines.\nIdempotent; no reindex. Needed once on an index built before source\noperations were recorded. Requires ADMIN of the drive (canManage).",
      args: { driveId: ph.ID({ required: true }), all: ph.Boolean() },
      type: ph.ref(SourceHistoryBackfill, { required: true }),
      resolve: resolver("Mutation", "knowledgeGraphBackfillSourceHistory"),
    }),
    schema.field(KnowledgeGraphNode, "topics", {
      type: ph.list(ph.String({ required: true }), { required: true }),
      resolve: resolver("KnowledgeGraphNode", "topics"),
    }),
    schema.field(KnowledgeGraphNode, "inDegree", {
      description:
        'Incoming knowledge edges (RELATES_TO, BUILDS_ON, …, CORE_IDEA, CHILD_MOC).\nDerived edges (INVOLVES, PROMOTED_TO) are excluded — the same population\nthe orphan predicate uses, so inDegree = 0 means "orphan".',
      type: ph.Int({ required: true }),
      resolve: resolver("KnowledgeGraphNode", "inDegree"),
    }),
    schema.field(KnowledgeGraphNode, "outDegree", {
      description: "Outgoing knowledge edges, same population as inDegree.",
      type: ph.Int({ required: true }),
      resolve: resolver("KnowledgeGraphNode", "outDegree"),
    }),
    schema.field(SemanticResult, "related", {
      description:
        "Nodes one knowledge link from this hit, ranked. Costs no extra query per\nhit — the whole result set's neighbourhood is read once and sliced — but\nit IS two extra queries for the search as a whole, so it is only computed\nwhen selected.\n\nOrdering is global across the result set: a node that several hits point\nat sorts above one that only this hit points at. Empty on hits from\n'knowledgeGraphSimilar' and 'knowledgeGraphSearchByEmbedding', which do\nnot expand.",
      args: { limit: ph.Int() },
      type: ph.list(ph.ref(GraphNeighbour, { required: true }), {
        required: true,
      }),
      resolve: resolver("SemanticResult", "related"),
    }),
    schema.field(SemanticResult, "linkedHits", {
      description:
        "Edges from this hit to OTHER hits in the same result set.\n\nThese can never appear in 'related', which by definition excludes nodes\nthat are themselves hits — and that exclusion is exactly wrong for\ncorrectness. Semantic search naturally returns both sides of a\ndisagreement, so the CONTRADICTS edge joining two hits is invisible\nwithout this field: a reader sees two confident claims and no sign that\none disputes the other.\n\nWritten source -> target like every other edge; the same hit-to-hit edge\nis reported on BOTH of its ends. Shares the neighbourhood 'related'\nreads, so selecting both costs no more than selecting one.",
      type: ph.list(ph.ref(GraphVia, { required: true }), { required: true }),
      resolve: resolver("SemanticResult", "linkedHits"),
    }),
    schema.field(KnowledgeGraphChangeEvent, "folded", {
      description:
        "Other operations on the document, counted by type, not listed.",
      type: ph.list(ph.ref(KnowledgeGraphChangeCount, { required: true }), {
        required: true,
      }),
      resolve: resolver("KnowledgeGraphChangeEvent", "folded"),
    }),
    schema.type(HybridResult),
  ];
}

/**
 * The subgraph's GraphQL document, compiled from the entries the way the
 * Switchboard compiles a `Subgraph` class. For a host that is not the
 * Switchboard: the in-page vault builds its schema from it.
 */
export function knowledgeGraphDocument(): DocumentNode {
  const { definition, diagnostics } = compileSubgraph({
    name: "knowledge-graph",
    entries: knowledgeGraphEntries(
      createSubgraphEntryBuilders<BaseSubgraph, Context, GraphQLResolveInfo>(),
    ),
  });
  if (definition === undefined) {
    throw new Error(
      `The knowledge-graph subgraph does not compile: ${diagnostics.map((d) => d.message).join("; ")}`,
    );
  }
  return projectSubgraphGraphQL(definition) as unknown as DocumentNode;
}
