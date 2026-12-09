/**
 * The types of the knowledge-graph subgraph, as `ph` descriptors.
 */
import { ph } from "document-model";

export const KnowledgeGraphNode = ph.object("KnowledgeGraphNode", {
  fields: {
    id: ph.String({ required: true }),
    documentId: ph.String({ required: true }),
    title: ph.String(),
    description: ph.String(),
    noteType: ph.String(),
    status: ph.String(),
    content: ph.String(),
    author: ph.String(),
    sourceOrigin: ph.String(),
    createdAt: ph.String(),
    addedAt: ph.String({
      description:
        "When the document entered this vault: its header's creation time.\ncreatedAt is when it was written, which for an imported note can be\nweeks earlier. Null until the document's next operation or a reindex\non an index that predates the field.",
    }),
    updatedAt: ph.String({ required: true }),
    documentType: ph.String({
      description:
        "The document's kind: bai/knowledge-note, bai/moc, bai/research-claim,\nbai/tension or bai/observation. Tensions and observations are indexed\nso search finds them and a note can show what involves it; they are\nnot knowledge nodes and never count as orphans.",
    }),
  },
});

export const KnowledgeGraphEdge = ph.object("KnowledgeGraphEdge", {
  fields: {
    id: ph.String({ required: true }),
    sourceDocumentId: ph.String({ required: true }),
    targetDocumentId: ph.String({ required: true }),
    linkType: ph.String(),
    targetTitle: ph.String(),
    updatedAt: ph.String({ required: true }),
    reason: ph.String({
      description:
        "Why this edge exists — the articulation test in data. Set through the\nrelationship's metadata (ADD_RELATIONSHIP / UPDATE_RELATIONSHIP with\n{ reason, confidence }); null for edges never articulated.",
    }),
    confidence: ph.String({
      description:
        "grounded | established | speculative — the author's confidence in the link.",
    }),
    metadataJson: ph.String({
      description:
        "The full relationship metadata object as stored, serialized.",
    }),
  },
});

export const GraphStats = ph.object("GraphStats", {
  fields: {
    nodeCount: ph.Int({
      required: true,
      description:
        "Every indexed node, all kinds. Divide by the per-kind counts below.",
    }),
    edgeCount: ph.Int({
      required: true,
      description:
        "Knowledge edges only (derived INVOLVES / PROMOTED_TO are excluded).",
    }),
    orphanCount: ph.Int({
      required: true,
      description:
        "Knowledge nodes (notes, MoCs, research claims) with no incoming knowledge edge.",
    }),
    noteCount: ph.Int({ required: true }),
    mocCount: ph.Int({ required: true }),
    claimCount: ph.Int({ required: true }),
    tensionCount: ph.Int({ required: true }),
    openTensionCount: ph.Int({ required: true }),
    observationCount: ph.Int({ required: true }),
    scopeCount: ph.Int({
      required: true,
      description:
        "Scope-of-work documents (projects live inside them as envelopes).",
    }),
    wbsCount: ph.Int({
      required: true,
      description: "Work breakdowns — the goal trees that deliver envelopes.",
    }),
    articulatedEdgeCount: ph.Int({
      required: true,
      description:
        "Knowledge edges carrying a reason. Coverage = this / edgeCount.",
    }),
  },
});

export const ConnectionResult = ph.object("ConnectionResult", {
  fields: {
    node: ph.ref(KnowledgeGraphNode, { required: true }),
    depth: ph.Int({ required: true }),
    viaLinkType: ph.String(),
  },
});

export const TopicInfo = ph.object("TopicInfo", {
  fields: {
    name: ph.String({ required: true }),
    noteCount: ph.Int({ required: true }),
  },
});

export const RelatedNode = ph.object("RelatedNode", {
  fields: {
    node: ph.ref(KnowledgeGraphNode, { required: true }),
    sharedTopics: ph.list(ph.String({ required: true }), { required: true }),
    sharedTopicCount: ph.Int({ required: true }),
  },
});

export const Triangle = ph.object("Triangle", {
  fields: {
    noteA: ph.ref(KnowledgeGraphNode, { required: true }),
    noteB: ph.ref(KnowledgeGraphNode, { required: true }),
    sharedTarget: ph.ref(KnowledgeGraphNode, { required: true }),
  },
});

export const GraphVia = ph.object("GraphVia", {
  description:
    "One edge, always written source -> target so there is no direction to\ndecode. Carries the articulation ('reason') when the link has one.",
  fields: {
    from: ph.String({ required: true }),
    fromTitle: ph.String(),
    to: ph.String({ required: true }),
    toTitle: ph.String(),
    linkType: ph.String(),
    reason: ph.String(),
    confidence: ph.String(),
  },
});

export const GraphNeighbour = ph.object("GraphNeighbour", {
  description:
    "A node one link away from a search hit. This is what turns a result list\ninto a map: the searcher sees not just which notes match, but what those\nnotes connect to and how.",
  fields: {
    documentId: ph.String({ required: true }),
    title: ph.String(),
    description: ph.String(),
    noteType: ph.String(),
    status: ph.String(),
    documentType: ph.String(),
    hitCount: ph.Int({
      required: true,
      description:
        "How many of this search's hits touch this node. Convergence is signal.",
    }),
    score: ph.Float({
      required: true,
      description:
        "Rank within this response. Not comparable across responses.",
    }),
    via: ph.list(ph.ref(GraphVia, { required: true }), {
      required: true,
      description: "The edges that reached it, narrowed to this hit.",
    }),
  },
});

export const SemanticResult = ph.object("SemanticResult", {
  description:
    "A ranked search hit. 'similarity' is the cosine similarity of the query and\nnote embeddings — a true 0..1 relevance, safe to compare, threshold and\nrender as a percentage. 'score' carries the same number for callers doing\ntheir own maths. 'matchedBy' is always [\"semantic\"].",
  fields: {
    node: ph.ref(KnowledgeGraphNode, { required: true }),
    similarity: ph.Float({ required: true }),
    score: ph.Float({ required: true }),
    matchedBy: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const HybridResult = ph.object("HybridResult", {
  fields: {
    node: ph.ref(KnowledgeGraphNode, { required: true }),
    score: ph.Float({ required: true }),
    matchedBy: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const SearchMode = ph.enum("SearchMode", { values: ["SEMANTIC"] });

export const OperationRecord = ph.object("OperationRecord", {
  fields: {
    id: ph.String({ required: true }),
    documentId: ph.String({ required: true }),
    operationType: ph.String({ required: true }),
    timestamp: ph.String({ required: true }),
    index: ph.Int({ required: true }),
    scope: ph.String({ required: true }),
    summary: ph.String(),
    signerAddress: ph.String(),
    signerApp: ph.String(),
    signerKey: ph.String({
      description:
        "did:key of the app instance whose key signed this operation.",
    }),
    signature: ph.String({
      description:
        '    The signature tuple as stored: "timestamp, did:key, actionHash,\n    prevStateHash, 0xsig". ECDSA P-256 / SHA-256 over\n    "Signed Operation:\n" + len + timestamp + did + hash + prevStateHash.\n    Verifiable by any reader with the did:key alone.',
    }),
    inputJson: ph.String({
      description:
        "The action's input, JSON-encoded — what this operation changed.",
    }),
  },
});

export const GraphDebugInfo = ph.object("GraphDebugInfo", {
  fields: {
    rawNodeCount: ph.Int({ required: true }),
    rawEdgeCount: ph.Int({ required: true }),
    rawNodes: ph.list(ph.ref(KnowledgeGraphNode, { required: true }), {
      required: true,
    }),
    rawEdges: ph.list(ph.ref(KnowledgeGraphEdge, { required: true }), {
      required: true,
    }),
    processorNamespace: ph.String({ required: true }),
  },
});

export const ReindexResult = ph.object("ReindexResult", {
  fields: {
    indexedNodes: ph.Int({ required: true }),
    indexedEdges: ph.Int({ required: true }),
    errors: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const KnowledgeGraphChangeMapRef = ph.object(
  "KnowledgeGraphChangeMapRef",
  {
    fields: {
      id: ph.String({ required: true }),
      title: ph.String({ required: true }),
    },
  },
);

export const KnowledgeGraphChangeNewMap = ph.object(
  "KnowledgeGraphChangeNewMap",
  {
    fields: {
      id: ph.String({ required: true }),
      title: ph.String({ required: true }),
      area: ph.String({
        description: "The title of the main area the map falls under.",
      }),
    },
  },
);

export const KnowledgeGraphChangeGrowth = ph.object(
  "KnowledgeGraphChangeGrowth",
  {
    fields: {
      notesThen: ph.Int({
        required: true,
        description: "Live notes (not archived) at since.",
      }),
      notesNow: ph.Int({ required: true, description: "Live notes now." }),
      from: ph.String({
        description:
          "When since predates the vault's first recorded activity: that activity; growth is counted from it (notesThen is then 0 because the vault did not exist yet).",
      }),
      notesAtStart: ph.Int({
        description:
          "With from: the live notes at the end of the vault's first import day (its first recorded state) — growth reads notesAtStart → notesNow, never 0 → notesNow.",
      }),
      newAreas: ph.list(
        ph.ref(KnowledgeGraphChangeMapRef, { required: true }),
        { required: true },
      ),
      newMaps: ph.list(ph.ref(KnowledgeGraphChangeNewMap, { required: true }), {
        required: true,
      }),
    },
  },
);

export const KnowledgeGraphChangeClaim = ph.object(
  "KnowledgeGraphChangeClaim",
  {
    fields: {
      documentId: ph.String({ required: true }),
      claim: ph.String({
        required: true,
        description: "The note's title: the claim.",
      }),
      gist: ph.String({ description: "The note's description." }),
      thenAt: ph.String({
        description:
          "On a then-claim of a note created in the window: when its first recorded state was written.",
      }),
    },
  },
);

export const KnowledgeGraphChangeVersions = ph.object(
  "KnowledgeGraphChangeVersions",
  { fields: { first: ph.String(), now: ph.String() } },
);

export const KnowledgeGraphChangeClaimText = ph.object(
  "KnowledgeGraphChangeClaimText",
  { fields: { claim: ph.String({ required: true }), gist: ph.String() } },
);

export const KnowledgeGraphChangeGistDiff = ph.object(
  "KnowledgeGraphChangeGistDiff",
  {
    fields: {
      then: ph.String({ required: true }),
      now: ph.String({ required: true }),
    },
  },
);

export const KnowledgeGraphChangeShift = ph.object(
  "KnowledgeGraphChangeShift",
  {
    fields: {
      documentId: ph.String({ required: true }),
      then: ph.ref(KnowledgeGraphChangeClaimText, { required: true }),
      now: ph.ref(KnowledgeGraphChangeClaimText, { required: true }),
      why: ph.String({
        description:
          "The SUPERSEDES reason, or the revision-history line added in the window.",
      }),
      replacedBy: ph.String({
        description: "The replacing note, for a supersession.",
      }),
      thenAt: ph.String({
        description:
          "For a note created in the window: when its first recorded state (the then) was written.",
      }),
      gistDiff: ph.ref(KnowledgeGraphChangeGistDiff, {
        description:
          "When the claim reads the same: the differing span of each gist, with a few words of context (at most 160 characters a side).",
      }),
    },
  },
);

export const KnowledgeGraphChangeArea = ph.object("KnowledgeGraphChangeArea", {
  fields: {
    id: ph.String({
      description: "Null for Elsewhere: notes in no main area.",
    }),
    title: ph.String({ required: true }),
    notesThen: ph.Int({ required: true }),
    notesNow: ph.Int({ required: true }),
    notesAtStart: ph.Int({
      description:
        "When since predates the vault: the area's live notes at the end of its first import day.",
    }),
    newCount: ph.Int({
      required: true,
      description:
        "How many notes are new in the area (uncapped; newClaims shows at most 8).",
    }),
    changedCount: ph.Int({
      required: true,
      description:
        "How many claims shifted in the area (uncapped; changedClaims shows at most 8).",
    }),
    retiredCount: ph.Int({
      required: true,
      description:
        "How many notes retired in the area (uncapped; retiredClaims shows at most 5).",
    }),
    mergedCount: ph.Int({
      required: true,
      description:
        "Supersessions that merged twin notes (same claim written twice): counted, never listed as changed.",
    }),
    versions: ph.ref(KnowledgeGraphChangeVersions, {
      description:
        "The git refs of the area's sources: as they stood at since (else first ingested) → latest. Null unless at least half of them carry one.",
    }),
    newClaims: ph.list(ph.ref(KnowledgeGraphChangeClaim, { required: true }), {
      required: true,
      description:
        "Notes created in the window, most connected first — with a query, its hits first in hit order and at most half the slots for the rest (at most 8); a note that replaced another is its shift's now, not new.",
    }),
    changedClaims: ph.list(
      ph.ref(KnowledgeGraphChangeShift, { required: true }),
      {
        required: true,
        description:
          "Claims the vault now states differently (at most 8; with a query, its hits first and at most half the slots for the rest).",
      },
    ),
    retiredClaims: ph.list(
      ph.ref(KnowledgeGraphChangeClaim, { required: true }),
      {
        required: true,
        description:
          "Notes archived in the window, still archived, and never replaced (at most 5).",
      },
    ),
  },
});

export const KnowledgeGraphChangeStory = ph.object(
  "KnowledgeGraphChangeStory",
  {
    fields: {
      growth: ph.ref(KnowledgeGraphChangeGrowth, { required: true }),
      areas: ph.list(ph.ref(KnowledgeGraphChangeArea, { required: true }), {
        required: true,
        description:
          "Main areas (the hub's CHILD_MOC maps) with any change, most changed first; Elsewhere (id null) last.",
      }),
    },
  },
);

export const KnowledgeGraphThenVsNow = ph.object("KnowledgeGraphThenVsNow", {
  fields: {
    then: ph.list(ph.ref(KnowledgeGraphChangeClaim, { required: true }), {
      required: true,
      description:
        "Claims as they stood at since that read differently now or are gone (at most 12).",
    }),
    now: ph.list(ph.ref(KnowledgeGraphChangeClaim, { required: true }), {
      required: true,
      description:
        "Claims as they stand now that read differently at since or are new (at most 12).",
    }),
    unchanged: ph.list(ph.ref(KnowledgeGraphChangeClaim, { required: true }), {
      required: true,
      description:
        "Claims held at since and now in the same words, listed once (at most 12).",
    }),
  },
});

export const KnowledgeGraphChangeWindow = ph.object(
  "KnowledgeGraphChangeWindow",
  {
    fields: {
      since: ph.String({ required: true }),
      until: ph.String({ required: true }),
      vaultStart: ph.String({
        description:
          "The vault's first recorded activity (its earliest operation or note creation); null on a cursor page or an empty vault.",
      }),
    },
  },
);

export const KnowledgeGraphChangeResolvedScope = ph.object(
  "KnowledgeGraphChangeResolvedScope",
  {
    fields: {
      kind: ph.String({
        required: true,
        description: "areas | source | vault | moc | search",
      }),
      id: ph.String({
        description:
          "The map, when kind is moc; title is also the hub's or drive's name, when kind is vault.",
      }),
      title: ph.String(),
      query: ph.String({
        description:
          "The search, when kind is search: the query and how many hits it started from (their linked notes join them).",
      }),
      hits: ph.Int(),
      areas: ph.list(ph.ref(KnowledgeGraphChangeMapRef, { required: true }), {
        description:
          "When kind is areas: the areas named, in the order asked, or those holding the most of q's note hits.",
      }),
      unknown: ph.list(ph.String({ required: true }), {
        description:
          "When kind is areas: the names asked for that no map has (never matched to a near title).",
      }),
      match: ph.String({
        description:
          "When kind is source: the text matched, and how many sources it matched.",
      }),
      sources: ph.Int(),
    },
  },
);

export const KnowledgeGraphChangeScope = ph.object(
  "KnowledgeGraphChangeScope",
  {
    fields: {
      moc: ph.String(),
      topic: ph.String(),
      documentIds: ph.list(ph.String({ required: true })),
      q: ph.String(),
      types: ph.list(ph.String({ required: true })),
      areas: ph.list(ph.String({ required: true }), {
        description: "The areas asked for: map ids or exact titles.",
      }),
      source: ph.String({
        description:
          "The text a source's title, provenance URL or folder path was matched against.",
      }),
      resolved: ph.ref(KnowledgeGraphChangeResolvedScope, {
        description:
          "What the scope resolved to: the areas named (or the areas q's notes concentrate in), the sources matched, the whole vault (q named the hub or the drive), one map, else a semantic search.",
      }),
    },
  },
);

export const KnowledgeGraphChangeTotals = ph.object(
  "KnowledgeGraphChangeTotals",
  {
    fields: {
      created: ph.Int({ required: true }),
      revised: ph.Int({ required: true }),
      superseded: ph.Int({ required: true }),
      archived: ph.Int({ required: true }),
      reverified: ph.Int({ required: true }),
      sourcesRevised: ph.Int({ required: true }),
      sourcesAdded: ph.Int({ required: true }),
      documents: ph.Int({
        required: true,
        description: "Distinct documents with at least one event.",
      }),
      operations: ph.Int({
        required: true,
        description: "Operations in the window, in scope.",
      }),
    },
  },
);

export const KnowledgeGraphFieldChange = ph.object(
  "KnowledgeGraphFieldChange",
  {
    description: "before is null when the field was not set before the window.",
    fields: { before: ph.String(), after: ph.String({ required: true }) },
  },
);

export const KnowledgeGraphContentChange = ph.object(
  "KnowledgeGraphContentChange",
  {
    fields: {
      before: ph.String({
        description:
          "The earlier text, its first 400 characters (the hunks carry the diff).",
      }),
      hunks: ph.list(ph.String({ required: true }), {
        required: true,
        description:
          "Up to six, each at most 400 characters: '-' removed lines, '+' added lines.",
      }),
      added: ph.Int({
        required: true,
        description:
          "Lines added and removed; a line that only moved is not counted.",
      }),
      removed: ph.Int({ required: true }),
    },
  },
);

export const KnowledgeGraphChangeFields = ph.object(
  "KnowledgeGraphChangeFields",
  {
    fields: {
      title: ph.ref(KnowledgeGraphFieldChange),
      description: ph.ref(KnowledgeGraphFieldChange),
      content: ph.ref(KnowledgeGraphContentChange),
    },
  },
);

export const KnowledgeGraphChangeSupersededBy = ph.object(
  "KnowledgeGraphChangeSupersededBy",
  {
    fields: {
      documentId: ph.String({ required: true }),
      title: ph.String({ required: true }),
      reason: ph.String(),
    },
  },
);

export const KnowledgeGraphChangeVersion = ph.object(
  "KnowledgeGraphChangeVersion",
  { fields: { before: ph.String(), after: ph.String({ required: true }) } },
);

export const KnowledgeGraphChangeSource = ph.object(
  "KnowledgeGraphChangeSource",
  {
    fields: {
      refBefore: ph.String(),
      refAfter: ph.String(),
      url: ph.String(),
      added: ph.Int({
        description:
          "Lines added; null when the earlier text was never recorded (run the history backfill).",
      }),
      removed: ph.Int({
        description:
          "Lines removed; null when the earlier text was never recorded.",
      }),
      hunks: ph.list(ph.String({ required: true }), { required: true }),
      noteIds: ph.list(ph.String({ required: true }), {
        required: true,
        description: "The first 20 notes derived from the source.",
      }),
      noteCount: ph.Int({
        required: true,
        description: "How many notes derive from the source.",
      }),
    },
  },
);

export const KnowledgeGraphChangeCount = ph.object(
  "KnowledgeGraphChangeCount",
  {
    fields: {
      operationType: ph.String({ required: true }),
      count: ph.Int({ required: true }),
    },
  },
);

export const KnowledgeGraphChangeEvent = ph.object(
  "KnowledgeGraphChangeEvent",
  {
    fields: {
      kind: ph.String({
        required: true,
        description:
          "created | revised | superseded | archived | restored | approved |\nreverified | source-added | source-revised | source-archived | source-deleted",
      }),
      documentId: ph.String({ required: true }),
      documentType: ph.String({ required: true }),
      title: ph.String({ required: true }),
      at: ph.String({ required: true }),
      by: ph.String(),
      significance: ph.Int({ required: true }),
      fields: ph.ref(KnowledgeGraphChangeFields),
      revisionNotes: ph.list(ph.String({ required: true }), {
        description:
          "Lines added under the note's '## Revision history' in the window.",
      }),
      supersededBy: ph.ref(KnowledgeGraphChangeSupersededBy),
      version: ph.ref(KnowledgeGraphChangeVersion),
      comment: ph.String(),
      source: ph.ref(KnowledgeGraphChangeSource),
      derivedFrom: ph.list(ph.String({ required: true })),
    },
  },
);

export const KnowledgeGraphChangeGroup = ph.object(
  "KnowledgeGraphChangeGroup",
  {
    fields: {
      key: ph.String({ required: true }),
      kind: ph.String({
        required: true,
        description: "moc | topic | folder | unplaced",
      }),
      id: ph.String(),
      title: ph.String({ required: true }),
      totals: ph.ref(KnowledgeGraphChangeTotals, { required: true }),
      highlights: ph.list(
        ph.ref(KnowledgeGraphChangeEvent, { required: true }),
        {
          required: true,
          description: "At most five, most significant first.",
        },
      ),
    },
  },
);

export const KnowledgeGraphChangeDigest = ph.object(
  "KnowledgeGraphChangeDigest",
  {
    description: "What changed in a window — see knowledgeGraphChanges.",
    fields: {
      window: ph.ref(KnowledgeGraphChangeWindow, { required: true }),
      scope: ph.ref(KnowledgeGraphChangeScope, {
        required: true,
        description:
          "The scope as asked (q is echoed, not the ids it resolved to).",
      }),
      totals: ph.ref(KnowledgeGraphChangeTotals, { required: true }),
      groups: ph.list(ph.ref(KnowledgeGraphChangeGroup, { required: true }), {
        required: true,
        description:
          "Every group with at least one event, most significant first; never paged.",
      }),
      events: ph.list(ph.ref(KnowledgeGraphChangeEvent, { required: true }), {
        description:
          "Present whenever a scope is given (moc, topic, documentIds, q); paged by limit/cursor.",
      }),
      nextCursor: ph.String(),
      story: ph.ref(KnowledgeGraphChangeStory, {
        description:
          "What the vault knows now that it did not before, by the hub's main areas —\nthe semantic layer to lead an answer with. Restricted to the scope when one is given.\nAbsent on a cursor page (the first page carried it).",
      }),
      thenVsNow: ph.ref(KnowledgeGraphThenVsNow, {
        description:
          'For a q or topic scope: the scope\'s claims as the vault held them at since, versus now\n("now" is the current state, even for a past until). Absent on a cursor page.',
      }),
    },
  },
);

export const SourceHistoryBackfill = ph.object("SourceHistoryBackfill", {
  fields: {
    sources: ph.Int({
      required: true,
      description: "Sources whose log was read.",
    }),
    documents: ph.Int({
      required: true,
      description:
        "Other indexed documents whose log was read (all: true only).",
    }),
    inserted: ph.Int({ required: true }),
    skipped: ph.Int({ required: true }),
    errors: ph.list(ph.String({ required: true }), { required: true }),
  },
});

export const KnowledgeGraphTimelineSourceRef = ph.object(
  "KnowledgeGraphTimelineSourceRef",
  {
    fields: {
      documentId: ph.String({ required: true }),
      title: ph.String({ required: true }),
    },
  },
);

export const KnowledgeGraphTimelineEarlier = ph.object(
  "KnowledgeGraphTimelineEarlier",
  {
    fields: {
      additionId: ph.String({ required: true }),
      links: ph.Int({ required: true }),
    },
  },
);

export const KnowledgeGraphTimelineTag = ph.object(
  "KnowledgeGraphTimelineTag",
  {
    fields: {
      name: ph.String({ required: true }),
      count: ph.Int({ required: true }),
    },
  },
);

export const KnowledgeGraphTimelineNoteRef = ph.object(
  "KnowledgeGraphTimelineNoteRef",
  {
    fields: {
      documentId: ph.String({ required: true }),
      title: ph.String({ required: true }),
    },
  },
);

export const KnowledgeGraphTimelineAddition = ph.object(
  "KnowledgeGraphTimelineAddition",
  {
    description:
      "One addition to the vault: what a person added at once — a file's folder,\na pasted source or a sources/batch call, a workflow's burst, an agent's\nsession — or notes that arrived without a source (written here, imported,\nor with no recorded source), grouped the same way.",
    fields: {
      id: ph.String({ required: true }),
      kind: ph.String({
        required: true,
        description:
          "file, text, feed, agent; or, for notes without a source: written (made in the vault), imported (an import), unsourced (no source recorded)",
      }),
      title: ph.String({
        required: true,
        description: "The folder's name, or the source's title",
      }),
      folderId: ph.String(),
      addedAt: ph.String({
        required: true,
        description:
          "When its first source entered the vault (header creation time)",
      }),
      lastAddedAt: ph.String({ required: true }),
      addedBy: ph.String({
        description:
          "Who added its first source: the source's createdBy, which any reader of the source document already sees",
      }),
      fileName: ph.String(),
      mimeType: ph.String(),
      sizeBytes: ph.Float(),
      method: ph.String(),
      tool: ph.String(),
      url: ph.String(),
      sourceType: ph.String(),
      sources: ph.Int({ required: true }),
      extracted: ph.Int({ required: true }),
      waiting: ph.Int({
        required: true,
        description: "INBOX and EXTRACTING: still to be read",
      }),
      archived: ph.Int({ required: true }),
      sourceIds: ph.list(ph.String({ required: true }), { required: true }),
      notes: ph.Int({ required: true }),
      firstNoteAt: ph.String(),
      lastNoteAt: ph.String(),
      writtenFrom: ph.String({
        description:
          "The earliest written date of its notes, when a day or more before it was added",
      }),
      topicIds: ph.list(ph.String({ required: true }), {
        required: true,
        description:
          "The topics it started: MoCs most of whose notes came from it and that did not exist before it; a MoC with no such majority goes to the latest addition at or before it",
      }),
      linksWithin: ph.Int({
        required: true,
        description:
          "Knowledge links (relates to, builds on, contradicts, supersedes) among its own notes",
      }),
      linksToEarlier: ph.Int({
        required: true,
        description:
          "Knowledge links between its notes and notes of earlier additions",
      }),
      earlier: ph.list(
        ph.ref(KnowledgeGraphTimelineEarlier, { required: true }),
        { required: true },
      ),
      tags: ph.list(ph.ref(KnowledgeGraphTimelineTag, { required: true }), {
        required: true,
      }),
      topNotes: ph.list(
        ph.ref(KnowledgeGraphTimelineNoteRef, { required: true }),
        { required: true, description: "Its most linked notes" },
      ),
      firstSources: ph.list(
        ph.ref(KnowledgeGraphTimelineSourceRef, { required: true }),
        {
          required: true,
          description:
            "Its first sources by arrival (at most 5), to open one directly; the rest are in its folder",
        },
      ),
    },
  },
);

export const KnowledgeGraphTimelineArrival = ph.object(
  "KnowledgeGraphTimelineArrival",
  {
    description:
      "A note's arrival: addedAt falls back to writtenAt on an index that predates added_at",
    fields: {
      documentId: ph.String({ required: true }),
      addedAt: ph.String(),
      writtenAt: ph.String(),
      additionId: ph.String(),
    },
  },
);

export const KnowledgeGraphTimelineTopic = ph.object(
  "KnowledgeGraphTimelineTopic",
  {
    fields: {
      documentId: ph.String({ required: true }),
      title: ph.String({ required: true }),
      addedAt: ph.String(),
      writtenAt: ph.String(),
      additionId: ph.String(),
    },
  },
);

export const KnowledgeGraphTimelineTotals = ph.object(
  "KnowledgeGraphTimelineTotals",
  {
    fields: {
      sources: ph.Int({ required: true }),
      notes: ph.Int({ required: true }),
      topics: ph.Int({ required: true }),
      links: ph.Int({ required: true }),
    },
  },
);

export const KnowledgeGraphSourceRow = ph.object("KnowledgeGraphSourceRow", {
  description:
    "A source as the Sources list shows it: its row in the index, never its text.",
  fields: {
    documentId: ph.ID({ required: true }),
    parentFolder: ph.ID({ description: "The drive folder it sits in." }),
    name: ph.String(),
    title: ph.String({ required: true }),
    description: ph.String(),
    status: ph.String({ required: true }),
    sourceType: ph.String(),
    author: ph.String(),
    url: ph.String(),
    addedAt: ph.String({
      required: true,
      description: "When it entered the vault.",
    }),
    createdAt: ph.String({
      description:
        "The state's createdAt: one instant for every source of a batch.",
    }),
    createdBy: ph.String(),
    updatedAt: ph.String(),
    extractedAt: ph.String(),
    publishedAt: ph.String(),
    originalFile: ph.String({
      description: "The original file's attachment ref.",
    }),
    originalFileName: ph.String(),
    originalAttachedAt: ph.String(),
    originalSizeBytes: ph.Float(),
    claimCount: ph.Int({
      required: true,
      description: "How many notes it says it became.",
    }),
  },
});

export const KnowledgeGraphSourceTimeline = ph.object(
  "KnowledgeGraphSourceTimeline",
  {
    description:
      "What was added to the vault, when, and what each addition became.",
    fields: {
      additions: ph.list(
        ph.ref(KnowledgeGraphTimelineAddition, { required: true }),
        { required: true },
      ),
      notes: ph.list(
        ph.ref(KnowledgeGraphTimelineArrival, { required: true }),
        { required: true },
      ),
      topics: ph.list(ph.ref(KnowledgeGraphTimelineTopic, { required: true }), {
        required: true,
      }),
      totals: ph.ref(KnowledgeGraphTimelineTotals, { required: true }),
    },
  },
);
