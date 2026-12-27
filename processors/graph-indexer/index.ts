import { RelationalDbProcessor } from "@powerhousedao/shared/processors";
import type { OperationWithContext } from "@powerhousedao/shared/document-model";
import { up } from "./migrations.js";
import type { DB, GraphSource } from "./schema.js";
import { sql, type Insertable, type Kysely } from "kysely";
import {
  ACTIVE_MODEL,
  deleteEmbedding,
  getStoredHash,
  sha256Hex,
  upsertEmbedding,
} from "./embedding-store.js";
import {
  DERIVED_LINK_TYPES,
  isIndexedLinkType,
  KNOWLEDGE_LINK_TYPES,
} from "./link-types.js";
import { isIndexedDocumentType, projectNode, type IndexedDocumentType } from "./project.js";
import { revisionOf, SOURCE_DOCUMENT_TYPE, SOURCE_ROW_VERSION, sourceRowOf } from "./source-timeline.js";
import { summarizeLink } from "./summarize.js";
import { normalizeTimestamp, operationRowOf, RECORDED_SOURCE_ACTIONS } from "./operation-row.js";
import {
  TensionAutomation,
  type TensionAutomationDeps,
} from "./automation.js";
import { DriveMembership, type DriveMembershipDeps } from "./membership.js";
import { catchUp, messageOf, recovery, type DocumentSource, type Recovery, type StoredOperation } from "./catch-up.js";
import { CONTAINMENT_RELATIONSHIP_TYPE, outgoingEdges } from "./containment.js";
import { advanceHead, headOf, noteOperation, PROJECTION_VERSION, setHead, type HeadRun } from "./heads.js";
import {
  normalizeEdgeMetadata,
  serializeEdgeMetadata,
} from "./edge-metadata.js";

/**
 * Embedding is SERVER-only. This processor also runs inside Connect's
 * in-browser reactor (that's how the browser's local graph_nodes gets
 * populated), and loading a ~30MB model there is exactly what made semantic
 * search break the Connect app. The browser instance indexes; the node
 * instance (local `ph vetra` or a deployed Switchboard) additionally embeds,
 * and browser searches reach those vectors through the subgraph.
 */
const EMBEDDING_ENABLED_DEFAULT = typeof window === "undefined";

/**
 * Optional wiring for one processor instance. Everything here has a safe
 * default so the codegen'd factory call shape keeps working.
 */
export type GraphIndexerOptions = {
  /**
   * Whether this instance embeds. Defaults to "not in a browser"; tests pass
   * `false` so `onOperations` can be driven without loading a model.
   */
  embed?: boolean;
  /**
   * Enable derived-document automation (see `automation.ts`). Needs the
   * host's reactor client and the drive id; absent → this instance only
   * reads. The factory enables it on the Switchboard host only.
   */
  automation?: TensionAutomationDeps;
  /**
   * Restrict indexing to documents that belong to one drive (see
   * `membership.ts`). Absent → every operation the filter admits is indexed,
   * whichever drive it came from — the pre-gate behaviour, kept for tests.
   */
  membership?: DriveMembershipDeps;
  /**
   * Where the documents themselves are read, for bringing the index up to
   * date (see `catch-up.ts`). Absent → the instance lives on deliveries alone.
   */
  source?: DocumentSource;
  /** Injectable clock (ms since epoch) for tests. */
  now?: () => number;
};

/** What the reactor calls a drive. */
const DRIVE_DOCUMENT_TYPE = "powerhouse/document-drive";

const RELATIONSHIP_ACTIONS: ReadonlySet<string> = new Set(["ADD_RELATIONSHIP", "REMOVE_RELATIONSHIP", "UPDATE_RELATIONSHIP"]);

/**
 * How far in the past an operation may be stamped and still count as LIVE
 * for automation purposes. Generous, to absorb clock skew between the client
 * that stamped the action and this host; still hours short of anything a
 * history replay would present.
 */
export const AUTOMATION_LIVE_WINDOW_MS = 5 * 60_000;

/** Text a note is embedded from. Content head is capped so growing note
 * bodies stay inside the model's 512-token window; the hash gate makes any
 * future change to this recipe an incremental re-embed. */
const EMBEDDED_CONTENT = 1500;
function embeddableText(row: {
  title: string | null;
  description: string | null;
  content: string | null;
}): string {
  return [row.title, row.description, row.content?.slice(0, EMBEDDED_CONTENT)]
    .filter((part): part is string => !!part && part.trim().length > 0)
    .join(" ");
}

/** Document types that can ever emit derived edges in `projectNode`. */
const TYPES_WITH_DERIVED_EDGES: ReadonlySet<string> = new Set([
  "bai/tension",
  "bai/observation",
  "powerhouse/scopeofwork",
]);

/** Multi-row insert chunk size for batched history / source writes. */
const WRITE_BATCH_CHUNK = 500;

type PendingOperationRow = ReturnType<typeof operationRowOf>;

type PendingEmbedJob = {
  document_id: string;
  title: string | null;
  description: string | null;
  content: string | null;
};

/** An operation read from the reactor, as the host would have delivered it. */
function entryOf(
  operation: StoredOperation,
  documentId: string,
  documentType: string,
  scope: string,
  resultingState?: string,
): OperationWithContext {
  return { operation, context: { documentId, documentType, scope, branch: "main", ordinal: 0, resultingState } };
}

export class GraphIndexerProcessor extends RelationalDbProcessor<DB> {
  private readonly embeddingEnabled: boolean;
  private readonly automation: TensionAutomation | null;
  /** Drive-membership gate; `null` means "index everything" (tests). */
  private readonly membership: DriveMembership | null;
  /** Wall-clock ms when this instance was created — see `isLiveOperation`. */
  private readonly startedAtMs: number;
  /**
   * Serialized background embedding queue (coalesced by document_id) so a
   * bulk batch never launches N concurrent ONNX inference calls onto
   * Switchboard's single Node thread.
   */
  private readonly embedQueue = new Map<string, PendingEmbedJob>();
  private embedDraining = false;
  private readonly source: DocumentSource | null;
  /** Bringing the index up to date; null without a `source`. */
  readonly recovery: Recovery | null;
  private closed = false;
  /** The last one at work: deliveries and the catch-up write one after another. */
  private turn: Promise<unknown> = Promise.resolve();

  constructor(
    namespace: string,
    filter: ConstructorParameters<typeof RelationalDbProcessor<DB>>[1],
    relationalDb: ConstructorParameters<typeof RelationalDbProcessor<DB>>[2],
    // The drive the factory made this processor for. The base class (≥
    // 6.2.3-dev.34) uses it to tell its own drive's deletion from another's.
    driveId?: string,
    options: GraphIndexerOptions = {},
  ) {
    super(namespace, filter, relationalDb, driveId);
    this.embeddingEnabled = options.embed ?? EMBEDDING_ENABLED_DEFAULT;
    this.startedAtMs = options.now?.() ?? Date.now();
    // `IRelationalDb` is a Kysely instance with namespace helpers; the
    // automation only needs the Kysely query surface.
    this.automation = options.automation
      ? new TensionAutomation(
          relationalDb as unknown as Kysely<DB>,
          options.automation,
        )
      : null;
    this.membership = options.membership
      ? new DriveMembership({ now: options.now, onUnknown: () => this.recovery?.retry(), ...options.membership })
      : null;
    this.source = options.source ?? null;
    this.recovery =
      this.source && driveId !== undefined
        ? recovery(`[GraphIndexer] Bringing drive ${driveId} up to date`, () => this.catchUp(driveId), () => !this.closed)
        : null;
  }

  private exclusively<T>(work: () => Promise<T>): Promise<T> {
    const turn = this.turn.then(work, work);
    this.turn = turn.catch(() => undefined);
    return turn;
  }

  /** Exposed for tests and for the factory's log line. */
  get membershipGated(): boolean {
    return this.membership !== null;
  }

  /**
   * Does this operation concern one of our documents? Relationship actions
   * are gated on their SOURCE (the note that carries the edge), deletions on
   * the document being deleted, everything else on the document the
   * operation was applied to. Open when no gate is configured.
   */
  private async isOurs(documentId: string): Promise<boolean> {
    if (!this.membership) return true;
    return this.membership.has(documentId);
  }

  /**
   * A recorded contradiction implies an open tension. Fire and forget: the
   * write must never hold the indexing cursor, and its failure is logged by
   * the automation itself.
   *
   * LIVE operations only. History must never cause writes: it already
   * happened, the tensions it implies are the agent's backlog, and writes
   * during boot are rolled back by the reactor while consuming ordinals.
   * Observed live, when every new instance was fed the whole history: two
   * day-old CONTRADICTS pairs replayed at boot produced 29 rolled-back
   * operations, a hole in the ordinal sequence, and a strict read model that
   * refused to boot across it.
   */
  private openTension(operation: StoredOperation): void {
    if (operation.action.type !== "ADD_RELATIONSHIP") return;
    const input = operation.action.input as { sourceId: string; targetId: string; relationshipType?: string };
    if (input.relationshipType !== "CONTRADICTS" || !this.isLiveOperation(operation.timestampUtcMs)) return;
    void this.automation?.onContradiction(input.sourceId, input.targetId);
  }

  /** Exposed for tests and for the factory's log line. */
  get automationEnabled(): boolean {
    return this.automation !== null;
  }

  /**
   * True when an operation was stamped after this instance started (minus
   * a skew allowance) — i.e. it is arriving as it happens, not as replay.
   * An unparseable timestamp is treated as historical: never write on a
   * guess.
   */
  isLiveOperation(timestampUtcMs: string | undefined): boolean {
    if (!timestampUtcMs) return false;
    const t = Date.parse(timestampUtcMs);
    if (Number.isNaN(t)) return false;
    return t >= this.startedAtMs - AUTOMATION_LIVE_WINDOW_MS;
  }

  static override getNamespace(driveId: string): string {
    return super.getNamespace(driveId);
  }

  override async initAndUpgrade(): Promise<void> {
    await up(this.relationalDb);

    // Self-healing backfill: embed every indexed note that has no vector for
    // the active model. Detached on purpose — registration must not block on
    // ~6s of inference — and hash-gated, so on an already-embedded drive it
    // costs one SQL round-trip. This is what makes "start the server and
    // semantic search just works" true for pre-existing documents: the
    // processor cursor has already consumed their history, so onOperations
    // alone would never see them again.
    if (this.embeddingEnabled) {
      void this.backfillMissingEmbeddings().catch((err) =>
        console.warn(`[GraphIndexer] Embedding backfill failed:`, err),
      );
    }
  }

  /**
   * Queues every note whose vector is missing, of another model, or made from
   * another text: an edit whose embedding failed, or was cut off by a stop,
   * is found by nothing else, as the index itself has taken that edit in.
   */
  private async backfillMissingEmbeddings(): Promise<void> {
    const rows = await this.relationalDb
      .selectFrom("graph_nodes")
      .leftJoin("note_embeddings", (join) =>
        join
          .onRef("note_embeddings.document_id", "=", "graph_nodes.document_id")
          .on("note_embeddings.model", "=", ACTIVE_MODEL),
      )
      .select([
        "graph_nodes.document_id as document_id",
        "graph_nodes.title as title",
        "graph_nodes.description as description",
        sql<string | null>`left(graph_nodes.content, ${sql.lit(EMBEDDED_CONTENT)})`.as("content"),
        "note_embeddings.content_hash as content_hash",
      ])
      .execute();
    let queued = 0;
    for (const { content_hash, ...row } of rows) {
      const text = embeddableText(row);
      if (!text || content_hash === (await sha256Hex(text))) continue;
      // The row as it is now, in turn with the deliveries: a newer text that was
      // queued meanwhile must not be followed by this older one.
      await this.exclusively(async () => {
        const now = await this.relationalDb
          .selectFrom("graph_nodes")
          .select(["document_id", "title", "description", "content"])
          .where("document_id", "=", row.document_id)
          .executeTakeFirst();
        if (now && !this.closed) this.enqueueEmbed(now);
      });
      queued++;
    }
    if (queued > 0) console.log(`[GraphIndexer] Embedding backfill: ${queued} note(s) without a current vector`);
  }

  /** Queue one node for serialized background embedding (latest wins per id). */
  private enqueueEmbed(row: PendingEmbedJob): void {
    this.embedQueue.set(row.document_id, row);
    if (this.embedDraining) return;
    this.embedDraining = true;
    void this.drainEmbedQueue();
  }

  private async drainEmbedQueue(): Promise<void> {
    try {
      while (this.embedQueue.size > 0) {
        const next = this.embedQueue.entries().next().value as
          | [string, PendingEmbedJob]
          | undefined;
        if (!next) break;
        const [docId, job] = next;
        this.embedQueue.delete(docId);
        try {
          await this.embedNode(job);
        } catch (err) {
          console.warn(
            `[GraphIndexer] Embed failed for ${docId}:`,
            err instanceof Error ? err.message : err,
          );
        }
      }
    } finally {
      this.embedDraining = false;
    }
  }

  /** Embed one node's text and upsert, skipping when hash+model are current. */
  private async embedNode(row: PendingEmbedJob): Promise<void> {
    const text = embeddableText(row);
    if (!text) return;
    const hash = await sha256Hex(text);
    const stored = await getStoredHash(this.relationalDb, row.document_id);
    if (stored && stored.contentHash === hash && stored.model === ACTIVE_MODEL)
      return;
    const { generateEmbedding } = await import("./embedder.js");
    const vector = await generateEmbedding(text);
    await upsertEmbedding(this.relationalDb, row.document_id, vector, hash);
  }

  override async onOperations(
    operations: OperationWithContext[],
  ): Promise<void> {
    if (operations.length === 0) return;
    try {
      await this.exclusively(() => this.takeIn(operations));
    } catch (error) {
      // The host gives nothing more to a processor that failed, even after a
      // restart. What this delivery brought is still in the documents.
      // Except the drive's own deletion: the host brings that again until it succeeds.
      if (!this.recovery || this.closed) throw error;
      console.warn(`[GraphIndexer] A delivery failed:`, messageOf(error));
      this.recovery.retry();
    }
  }

  private async takeIn(operations: OperationWithContext[]): Promise<void> {

    // Deduplicate: keep the last GLOBAL-scope op per document for state
    // reconciliation. Document-scope ops (ADD_RELATIONSHIP / REMOVE_RELATIONSHIP)
    // are applied individually as they arrive — edges aren't a reduction
    // of doc state.
    const lastByDocument = new Map<string, OperationWithContext>();
    // Sources: the last state per source, kept as a small row for the
    // source timeline (graph_sources) — never a node, never activity.
    const lastBySource = new Map<string, OperationWithContext>();
    // Operation history rows buffered across the batch and flushed in chunks
    // so a 500-op batch costs 1 INSERT instead of 500 round-trips.
    const pendingOpRows: PendingOperationRow[] = [];
    // How far this delivery takes the index in each document.
    const runs = new Map<string, HeadRun>();
    // Documents whose change came without the state it left.
    const stateless = new Set<string>();
    // Documents that came into the drive and did not leave it again, or the reverse.
    const placed = new Map<string, boolean>();

    // Membership first, for the whole batch: the containment edge that
    // makes a new document "ours" travels in the same job as its initial
    // state, so the gate must have seen it before judging that state.
    if (this.membership) {
      for (const { operation, context } of operations) {
        this.membership.observe({
          documentId: context.documentId,
          actionType: operation.action.type,
          input: operation.action.input,
        });
        const { sourceId, targetId, relationshipType } = (operation.action.input ?? {}) as Partial<Record<string, string>>;
        if (sourceId === this.membership.driveId && relationshipType === CONTAINMENT_RELATIONSHIP_TYPE && targetId) {
          if (operation.action.type === "ADD_RELATIONSHIP") placed.set(targetId, true);
          if (operation.action.type === "REMOVE_RELATIONSHIP") placed.set(targetId, false);
        }
      }
    }

    for (const entry of operations) {
      const { operation, context } = entry;
      const documentId = context.documentId;

      // What happens to another drive says nothing about our documents.
      if (this.membership && context.documentType === DRIVE_DOCUMENT_TYPE && documentId !== this.membership.driveId) continue;

      // A source is kept only as its row — no edges, no activity. Its
      // deletion still goes through the deletion branch below.
      if (
        context.documentType === SOURCE_DOCUMENT_TYPE &&
        operation.action.type !== "DELETE_DOCUMENT" &&
        operation.action.type !== "PURGE_DOCUMENT"
      ) {
        if (!(await this.isOurs(documentId))) continue;
        if (RECORDED_SOURCE_ACTIONS.has(operation.action.type)) {
          this.enqueueOperationRow(pendingOpRows, entry);
        }
        noteOperation(runs, documentId, context.scope, operation.index);
        if (context.resultingState) lastBySource.set(documentId, entry);
        else stateless.add(documentId);
        continue;
      }

      // Handle reactor-native relationship system actions first. These
      // fire in `document` scope on the SOURCE document of the edge and
      // are the sole source-of-truth for graph_edges now that note/moc
      // state no longer carries inline links.
      if (operation.action.type === "ADD_RELATIONSHIP") {
        const input = operation.action.input as {
          sourceId: string;
          targetId: string;
          relationshipType?: string;
          metadata?: unknown;
        };
        if (!(await this.isOurs(input.sourceId))) continue;
        const targetTitle = await this.applyAddRelationship(input);
        await this.enqueueLinkActivity(pendingOpRows, entry, targetTitle);
        noteOperation(runs, input.sourceId, "document", operation.index);
        this.openTension(operation);
        continue;
      }
      if (operation.action.type === "REMOVE_RELATIONSHIP") {
        const input = operation.action.input as {
          sourceId: string;
          targetId: string;
          relationshipType?: string;
        };
        if (!(await this.isOurs(input.sourceId))) continue;
        await this.applyRemoveRelationship(input);
        await this.enqueueLinkActivity(pendingOpRows, entry);
        noteOperation(runs, input.sourceId, "document", operation.index);
        continue;
      }
      // Articulation after the fact: the reactor's UPDATE_RELATIONSHIP
      // replaces an edge's metadata without touching its ordering.
      if (operation.action.type === "UPDATE_RELATIONSHIP") {
        const input = operation.action.input as {
          sourceId: string;
          targetId: string;
          relationshipType?: string;
          metadata?: unknown;
        };
        if (!(await this.isOurs(input.sourceId))) continue;
        await this.applyUpdateRelationship(input, operation.timestampUtcMs);
        await this.enqueueLinkActivity(pendingOpRows, entry);
        noteOperation(runs, input.sourceId, "document", operation.index);
        continue;
      }

      // Handle document/drive deletion. Three signals, any suffices:
      //  - DELETE_NODE on a drive document (the file left the tree);
      //  - DELETE_DOCUMENT, the reactor's own system action on the deleted
      //    document itself (`deleteDocuments` emits it whether or not any
      //    drive still listed the file). Without the second, a document
      //    deleted through the reactor API left a ghost row here;
      //  - PURGE_DOCUMENT (≥ 6.2.3-dev.34), the erasure marker. A purged
      //    document's other operations are never delivered, so this is the
      //    only chance to forget it — and it must be forgotten entirely.
      if (
        context.documentType === DRIVE_DOCUMENT_TYPE &&
        operation.action.type === "DELETE_NODE"
      ) {
        // Another drive removing a file says nothing about our index.
        if (this.membership && documentId !== this.membership.driveId) continue;
        const deleteInput = operation.action.input as { id: string };
        await this.flushOperationRows(pendingOpRows);
        await this.deleteNode(deleteInput.id);
        for (const kept of [lastByDocument, lastBySource, runs, stateless]) kept.delete(deleteInput.id);
        continue;
      }
      if (
        operation.action.type === "DELETE_DOCUMENT" ||
        operation.action.type === "PURGE_DOCUMENT"
      ) {
        const target =
          (operation.action.input as { documentId?: string }).documentId ??
          documentId;
        // Our own vault drive deleted or purged: the whole projection is its
        // data. The base class matches by the drive id the factory passed,
        // so another drive's deletion never lands here. Nothing after the
        // drive's own deletion is delivered, so stop.
        if (this.isNamespaceDrive(target)) {
          this.closed = true;
          await this.dropNamespace();
          console.log(
            `[GraphIndexer] Drive ${target} ${operation.action.type === "PURGE_DOCUMENT" ? "purged" : "deleted"}: dropped namespace ${this.namespace}`,
          );
          return;
        }
        // Flush any buffered history rows before deleting so rows written for
        // `target` earlier in this same batch are deleted rather than re-inserted.
        await this.flushOperationRows(pendingOpRows);
        // Membership is gone by now (the reactor drops containment first),
        // so use the index itself as the answer: deleting a row we never
        // had is a no-op.
        await this.deleteNode(target);
        for (const kept of [lastByDocument, lastBySource, runs, stateless]) kept.delete(target);
        continue;
      }

      // Not an operation the index keeps, but one it has seen.
      if (documentId === this.membership?.driveId) noteOperation(runs, documentId, context.scope, operation.index);

      // Only indexed document types take part in state reconciliation —
      // see `project.ts` for the list and why tensions/observations are in.
      if (!isIndexedDocumentType(context.documentType)) continue;
      if (!(await this.isOurs(documentId))) continue;

      // Index operation for history tracking (batched across this call)
      this.enqueueOperationRow(pendingOpRows, entry);
      noteOperation(runs, documentId, context.scope, operation.index);

      // Collect last state per document
      if (context.resultingState) lastByDocument.set(documentId, entry);
      else stateless.add(documentId);
    }

    if (this.source) {
      for (const [documentId, isHere] of placed) {
        // One that was made elsewhere brings none of its earlier operations and links.
        if (isHere && runs.get(documentId)?.document?.[0] !== 0) stateless.add(documentId);
        if (isHere) continue;
        await this.flushOperationRows(pendingOpRows);
        await this.deleteNode(documentId);
        for (const kept of [lastByDocument, lastBySource, runs, stateless]) kept.delete(documentId);
      }
    }

    /** Documents of which something was not written: their heads stay behind. */
    const failed = new Set<string>([
      ...(await this.flushOperationRows(pendingOpRows)),
      ...(await this.reconcileSources(lastBySource)),
    ]);

    // Reconcile each changed document from its resulting state
    for (const [documentId, entry] of lastByDocument) {
      try {
        const stateJson = entry.context.resultingState;
        const documentType = entry.context.documentType;
        if (!stateJson || !isIndexedDocumentType(documentType)) continue;

        const parsed = JSON.parse(stateJson) as {
          global?: Record<string, unknown>;
          header?: { createdAtUtcIso?: unknown };
        };
        // The last operation for this document carries the real edit time.
        const updatedAt = entry.operation.timestampUtcMs ?? new Date().toISOString();
        await this.reconcileNode(documentId, documentType, parsed.global ?? parsed, {
          // When the document entered the vault. The reactor serialises the
          // resulting state with its header; without one, null — never a guess
          // from the written date, which is what `created_at` already holds.
          addedAt: typeof parsed.header?.createdAtUtcIso === "string" ? parsed.header.createdAtUtcIso : null,
          updatedAt,
        });
        const run = runs.get(documentId);
        if (run) run.stateAt = updatedAt;
      } catch (err: unknown) {
        failed.add(documentId);
        console.error(
          `[GraphIndexer] Error reconciling document ${documentId}:`,
          err,
        );
      }
    }

    if (failed.size > 0) this.recovery?.retry();
    for (const [documentId, run] of runs) {
      if (failed.has(documentId) || (this.source && stateless.has(documentId))) continue;
      await advanceHead(this.relationalDb, documentId, run);
    }
    if (this.source) for (const documentId of stateless) await this.readAnew(documentId, this.source);
  }

  /** A document's node, topics and derived edges from its state, and its embedding if the text changed. */
  private async reconcileNode(
    documentId: string,
    documentType: IndexedDocumentType,
    global: Record<string, unknown>,
    // `updatedAt` must be the time the DOCUMENT changed, not the time the
    // indexer touched the row. Wall-clock here made every reindex stamp all
    // nodes with one instant, which silently destroyed `knowledgeGraphRecent`
    // ordering and left STALE_NOTES with nothing but DRAFT counts to work from.
    { addedAt, updatedAt: documentUpdatedAt }: { addedAt: string | null; updatedAt: string },
  ): Promise<void> {
    const { topics, derivedEdges, ...row } = projectNode(documentType, global);

    // Upsert node
    await this.relationalDb
      .insertInto("graph_nodes")
      .values({
        id: documentId,
        document_id: documentId,
        ...row,
        added_at: addedAt,
        updated_at: documentUpdatedAt,
      })
      .onConflict((oc) =>
        oc.column("document_id").doUpdateSet({
          ...row,
          // A document enters the vault once: keep the earliest time any
          // operation's header gives. LEAST skips NULL, so a row the
          // migration could only estimate takes the header's own time.
          added_at: (eb) => eb.fn<string | null>("least", [eb.ref("graph_nodes.added_at"), eb.ref("excluded.added_at")]),
          updated_at: documentUpdatedAt,
        }),
      )
      .execute();

    // Reconcile topics: delete old, insert new
    await this.relationalDb
      .deleteFrom("graph_topics")
      .where("document_id", "=", documentId)
      .execute();

    if (topics.length > 0) {
      await this.relationalDb
        .insertInto("graph_topics")
        .values(
          topics.map((name, idx) => ({
            id: `${documentId}-topic-${idx}`,
            document_id: documentId,
            name,
            updated_at: documentUpdatedAt,
          })),
        )
        .execute();
    }

    // Reconcile DERIVED edges (tension → involved notes, observation →
    // promoted note, scope → deliverables/citations) only for document
    // types that can emit them; skip the DELETE on notes/MoCs/claims/WBS.
    if (
      derivedEdges.length > 0 ||
      TYPES_WITH_DERIVED_EDGES.has(documentType)
    ) {
      await this.reconcileDerivedEdges(
        documentId,
        derivedEdges,
        documentUpdatedAt,
      );
    }

    const content = row.content;

    // Edges are NOT reconciled from doc state anymore — they live in
    // the reactor's DocumentRelationship table, populated via
    // ADD_RELATIONSHIP / REMOVE_RELATIONSHIP and mirrored into
    // graph_edges by `applyAddRelationship` / `applyRemoveRelationship`.

    // Re-embed when the embeddable text changed (server only; the hash
    // gate inside embedNode makes this a no-op for topic/status/link
    // churn that doesn't touch title/description/content). Queued
    // serially so ~12ms of inference never delays cursor advancement and
    // bulk batches never stampede the Node event loop.
    if (this.embeddingEnabled) {
      this.enqueueEmbed({
        document_id: documentId,
        title: row.title,
        description: row.description,
        content,
      });
    }
  }

  /**
   * Mirror an ADD_RELATIONSHIP event into `graph_edges`. Backfills the
   * `target_title` from `graph_nodes` if the target is already indexed;
   * otherwise leaves it null (rendering falls back to the target's slug
   * until the target's own state reconciles).
   *
   * Only KNOWLEDGE relationship types are indexed. The reactor reuses
   * ADD_RELATIONSHIP for its own containment bookkeeping — adding a file to
   * a drive emits `(drive, document, "child")` — and indexing those gave the
   * drive an outgoing edge to every document in the vault, which made orphan
   * detection structurally impossible and inflated every edge-derived
   * metric. See `link-types.ts` for the full rationale; drive membership
   * still comes from the drive document's own node tree.
   */
  private async applyAddRelationship(input: {
    sourceId: string;
    targetId: string;
    relationshipType?: string;
    metadata?: unknown;
  }): Promise<string | null> {
    if (!input.sourceId || !input.targetId) return null;
    const relType = input.relationshipType ?? null;
    if (!isIndexedLinkType(relType)) return null;
    const now = new Date().toISOString();
    const edgeId = `${input.sourceId}-${input.targetId}-${relType}`;
    const metadata = serializeEdgeMetadata(normalizeEdgeMetadata(input.metadata));

    let targetTitle: string | null = null;
    try {
      const row = await this.relationalDb
        .selectFrom("graph_nodes")
        .where("document_id", "=", input.targetId)
        .select("title")
        .executeTakeFirst();
      targetTitle = row?.title ?? null;
    } catch {
      // graph_nodes lookup is best-effort; non-fatal
    }

    await this.relationalDb
      .insertInto("graph_edges")
      .values({
        id: edgeId,
        source_document_id: input.sourceId,
        target_document_id: input.targetId,
        link_type: relType,
        target_title: targetTitle,
        updated_at: now,
        metadata,
      })
      .onConflict((oc) =>
        oc.column("id").doUpdateSet({
          link_type: (eb) => eb.ref("excluded.link_type"),
          target_title: (eb) => eb.ref("excluded.target_title"),
          updated_at: (eb) => eb.ref("excluded.updated_at"),
          // Mirror the reactor: a repeated ADD is a no-op for metadata,
          // UPDATE_RELATIONSHIP is how it changes. A row that has none yet
          // (pre-metadata projection) takes what the replay offers.
          metadata: (eb) =>
            eb.fn.coalesce("graph_edges.metadata", eb.ref("excluded.metadata")),
        }),
      )
      .execute();
    return targetTitle;
  }

  private async applyUpdateRelationship(
    input: {
      sourceId: string;
      targetId: string;
      relationshipType?: string;
      metadata?: unknown;
    },
    timestampUtcMs: string | undefined,
  ): Promise<void> {
    if (!input.sourceId || !input.targetId) return;
    const relType = input.relationshipType ?? null;
    if (!isIndexedLinkType(relType)) return;
    await this.relationalDb
      .updateTable("graph_edges")
      .set({
        metadata: serializeEdgeMetadata(normalizeEdgeMetadata(input.metadata)),
        updated_at: timestampUtcMs ?? new Date().toISOString(),
      })
      .where("id", "=", `${input.sourceId}-${input.targetId}-${relType}`)
      .execute();
  }

  /**
   * Replace this document's derived edges with the set implied by its
   * current state. Only `DERIVED_LINK_TYPES` rows with this source are
   * touched, so a manually added knowledge edge from a tension (if anyone
   * ever does that) survives.
   */
  private async reconcileDerivedEdges(
    documentId: string,
    edges: Array<{ linkType: string; targetId: string }>,
    updatedAt: string,
  ): Promise<void> {
    await this.relationalDb
      .deleteFrom("graph_edges")
      .where("source_document_id", "=", documentId)
      .where("link_type", "in", [...DERIVED_LINK_TYPES])
      .execute();
    if (edges.length === 0) return;

    const targetIds = [...new Set(edges.map((e) => e.targetId))];
    const titles = new Map<string, string | null>();
    try {
      const rows = await this.relationalDb
        .selectFrom("graph_nodes")
        .where("document_id", "in", targetIds)
        .select(["document_id", "title"])
        .execute();
      for (const r of rows) titles.set(r.document_id, r.title);
    } catch {
      // titles are a rendering convenience; the edge is the fact
    }

    const values = new Map<
      string,
      {
        id: string;
        source_document_id: string;
        target_document_id: string;
        link_type: string;
        target_title: string | null;
        updated_at: string;
      }
    >();
    for (const e of edges) {
      const id = `${documentId}-${e.targetId}-${e.linkType}`;
      values.set(id, {
        id,
        source_document_id: documentId,
        target_document_id: e.targetId,
        link_type: e.linkType,
        target_title: titles.get(e.targetId) ?? null,
        updated_at: updatedAt,
      });
    }
    await this.relationalDb
      .insertInto("graph_edges")
      .values([...values.values()])
      .onConflict((oc) =>
        oc.column("id").doUpdateSet({
          target_title: (eb) => eb.ref("excluded.target_title"),
          updated_at: (eb) => eb.ref("excluded.updated_at"),
        }),
      )
      .execute();
  }

  /**
   * Deletes unconditionally — including for non-knowledge types, which
   * `applyAddRelationship` no longer indexes. A projection that predates that
   * change still holds `child` rows, and a REMOVE_RELATIONSHIP is a free
   * chance to drop one; deleting a row that isn't there costs nothing.
   */
  private async applyRemoveRelationship(input: {
    sourceId: string;
    targetId: string;
    relationshipType?: string;
  }): Promise<void> {
    if (!input.sourceId || !input.targetId) return;
    const relType = input.relationshipType ?? null;
    const edgeId = `${input.sourceId}-${input.targetId}-${relType ?? "_"}`;
    await this.relationalDb
      .deleteFrom("graph_edges")
      .where("id", "=", edgeId)
      .execute();
  }

  /**
   * Buffer one history row per global/source operation (see `operation-row.ts`).
   * Flushed in chunks by `flushOperationRows`. Non-critical: errors are caught.
   */
  private enqueueOperationRow(
    buffer: PendingOperationRow[],
    entry: OperationWithContext,
  ): void {
    try {
      const { operation, context } = entry;
      buffer.push(
        operationRowOf({
          documentId: context.documentId,
          documentType: context.documentType,
          index: operation.index,
          type: operation.action.type,
          input: operation.action.input,
          timestampUtcMs: operation.timestampUtcMs,
          scope: context.scope,
          signer: operation.action.context?.signer,
        }),
      );
    } catch {
      // non-critical — don't block state reconciliation
    }
  }

  /**
   * Flush buffered history rows in multi-row INSERT chunks. On a chunk error,
   * falls back row-by-row so one bad row can never drop the rest of the batch.
   * Answers with the documents whose rows are not all there.
   */
  private async flushOperationRows(
    buffer: PendingOperationRow[],
  ): Promise<Set<string>> {
    const failed = new Set<string>();
    const rows = buffer.splice(0, buffer.length);
    for (let i = 0; i < rows.length; i += WRITE_BATCH_CHUNK) {
      const chunk = rows.slice(i, i + WRITE_BATCH_CHUNK);
      try {
        await this.relationalDb
          .insertInto("graph_operations")
          .values(chunk)
          .onConflict((oc) => oc.column("id").doNothing())
          .execute();
      } catch {
        for (const row of chunk) {
          try {
            await this.relationalDb
              .insertInto("graph_operations")
              .values(row)
              .onConflict((oc) => oc.column("id").doNothing())
              .execute();
          } catch {
            // non-critical — don't block state reconciliation
            failed.add(row.document_id);
          }
        }
      }
    }
    return failed;
  }

  /**
   * A link change is activity on the note the link starts from. The
   * reactor numbers `document`-scope operations separately from `global`
   * ones, so the row id carries the scope: `<documentId>-document-<index>`
   * cannot collide with the `<documentId>-<index>` of a global operation.
   * When `knownTargetTitle` is passed (from `applyAddRelationship`), skips the
   * duplicate `graph_nodes` lookup. Non-critical like every other activity
   * write: a failure here is swallowed so it can never stop the edge itself.
   */
  private async enqueueLinkActivity(
    buffer: PendingOperationRow[],
    entry: OperationWithContext,
    knownTargetTitle?: string | null,
  ): Promise<void> {
    try {
      const { operation, context } = entry;
      const input = operation.action.input as Record<string, unknown>;
      const sourceId = typeof input.sourceId === "string" ? input.sourceId : "";
      const targetId = typeof input.targetId === "string" ? input.targetId : "";
      if (!sourceId || !targetId) return;
      let targetTitle: string | null;
      if (knownTargetTitle !== undefined) {
        targetTitle = knownTargetTitle;
      } else {
        const target = await this.relationalDb
          .selectFrom("graph_nodes")
          .select("title")
          .where("document_id", "=", targetId)
          .executeTakeFirst();
        targetTitle = target?.title ?? null;
      }
      const summary = summarizeLink(operation.action.type, input, targetTitle);
      const signer = operation.action.context?.signer as
        | {
            user?: { address?: string };
            app?: { name?: string; key?: string };
            signatures?: Array<string | string[]>;
          }
        | undefined;
      const lastSignature = signer?.signatures?.at(-1);
      const signature =
        lastSignature === undefined
          ? null
          : Array.isArray(lastSignature)
            ? lastSignature.join(", ")
            : lastSignature;
      buffer.push({
        id: `${sourceId}-document-${operation.index}`,
        document_id: sourceId,
        document_type: context.documentType,
        operation_type: operation.action.type,
        timestamp: normalizeTimestamp(
          operation.timestampUtcMs ?? new Date().toISOString(),
        ),
        index: operation.index,
        scope: context.scope ?? "document",
        summary,
        input_json: JSON.stringify(input),
        signer_address: signer?.user?.address || null,
        signer_app: signer?.app?.name || null,
        signer_key: signer?.app?.key || null,
        signature,
      });
    } catch {
      // non-critical — the edge write has already happened
    }
  }

  async onDisconnect(): Promise<void> {
    // The indexed data stays, for the next start.
    this.closed = true;
  }

  /**
   * Each changed source's row, from its last resulting state. The row is
   * what the timeline reads — title, status, file, who and when, its claims —
   * never the source's text, so a 921-chapter book costs 921 small rows.
   */
  private async reconcileSources(
    lastBySource: Map<string, OperationWithContext>,
  ): Promise<Set<string>> {
    const failed = new Set<string>();
    const rows: Insertable<GraphSource>[] = [];
    const warn = (documentId: string, err: unknown) => {
      failed.add(documentId);
      console.warn(`[GraphIndexer] Source row failed for ${documentId}:`, messageOf(err));
    };
    for (const [documentId, entry] of lastBySource) {
      try {
        const stateJson = entry.context.resultingState;
        if (!stateJson) continue;
        const parsed = JSON.parse(stateJson) as { global?: Record<string, unknown>; header?: Record<string, unknown> };
        const row = sourceRowOf({ header: { ...parsed.header, id: documentId }, state: { global: parsed.global ?? parsed } });
        if (!row) continue;
        // The resulting state's header may not carry the change time; the operation's is it.
        if (!row.updatedAt) row.updatedAt = String(entry.operation.timestampUtcMs);
        rows.push({
          document_id: documentId,
          row_json: JSON.stringify(row),
          revision: revisionOf(parsed),
          version: SOURCE_ROW_VERSION,
          updated_at: entry.operation.timestampUtcMs,
        });
      } catch (err) {
        warn(documentId, err);
      }
    }
    for (let i = 0; i < rows.length; i += WRITE_BATCH_CHUNK) {
      const chunk = rows.slice(i, i + WRITE_BATCH_CHUNK);
      try {
        await this.upsertSources(chunk);
      } catch {
        // One bad row must not take the others with it.
        for (const row of chunk) await this.upsertSources([row]).catch((err: unknown) => warn(row.document_id, err));
      }
    }
    return failed;
  }

  private async upsertSources(rows: Insertable<GraphSource>[]): Promise<void> {
    await this.relationalDb
      .insertInto("graph_sources")
      .values(rows)
      .onConflict((oc) =>
        oc
          .column("document_id")
          .doUpdateSet((eb) => ({
            row_json: eb.ref("excluded.row_json"),
            revision: eb.ref("excluded.revision"),
            version: eb.ref("excluded.version"),
            updated_at: eb.ref("excluded.updated_at"),
          }))
          // Never back to an older state: an operation delivered late, or a row a reindex read newer.
          .where((eb) =>
            eb.or([
              eb("graph_sources.revision", "<=", eb.ref("excluded.revision")),
              eb("excluded.revision", "<", 0),
              eb("graph_sources.version", "<", SOURCE_ROW_VERSION),
            ]),
          ),
      )
      .execute();
  }

  // --- Bringing the index up to date (catch-up.ts) ---

  private async catchUp(driveId: string): Promise<void> {
    if (!this.source) return;
    const started = Date.now();
    const db = this.relationalDb;
    const { documents, behind, gone, unheld } = await catchUp(db, this.source, this, driveId, () => !this.closed);
    if (this.closed) return;
    // A link keeps the title its target had when the link was made. The replay
    // after each update used to bring it up to date.
    await db
      .updateTable("graph_edges")
      .from("graph_nodes")
      .set((eb) => ({ target_title: eb.ref("graph_nodes.title") }))
      .whereRef("graph_nodes.document_id", "=", "graph_edges.target_document_id")
      .where((eb) => eb("graph_edges.target_title", "is distinct from", eb.ref("graph_nodes.title")))
      .execute();
    await db
      .deleteFrom("note_embeddings")
      .where("document_id", "not in", db.selectFrom("graph_nodes").select("document_id"))
      .execute();
    if (unheld > 0) {
      console.warn(
        `[GraphIndexer] ${unheld} document(s) of drive ${driveId} lack the drive's "child" relationship, so their changes are not indexed. scripts/repair-containment.mjs adds it.`,
      );
    }
    console.log(
      `[GraphIndexer] Drive ${driveId} is up to date: ${documents} document(s) compared, ${behind} read, ${gone} removed, ${Date.now() - started} ms`,
    );
  }

  /** The index takes in what it lacks of one document, from the document as it is now. */
  bringUpToDate(documentId: string): Promise<void> {
    return this.exclusively(async () => {
      if (this.source && !this.closed) await this.readAnew(documentId, this.source);
    });
  }

  forget(documentId: string): Promise<void> {
    return this.exclusively(() => this.deleteNode(documentId));
  }

  /** The drive's own history: which documents came and went. */
  bringDriveUpToDate(revision: number): Promise<void> {
    return this.exclusively(async () => {
      if (!this.source || this._driveId === undefined || this.closed) return;
      const head = await headOf(this.relationalDb, this._driveId);
      const missed = await this.source.operations(this._driveId, "document", head?.document_head ?? 0);
      const rows: PendingOperationRow[] = [];
      const placed = new Map<string, boolean>();
      for (const operation of missed) {
        const { type, input } = operation.action;
        if (!RELATIONSHIP_ACTIONS.has(type)) continue;
        await this.enqueueLinkActivity(rows, entryOf(operation, this._driveId, DRIVE_DOCUMENT_TYPE, "document"));
        const { targetId, relationshipType } = input as Partial<Record<string, string>>;
        if (targetId && relationshipType === CONTAINMENT_RELATIONSHIP_TYPE && type !== "UPDATE_RELATIONSHIP") {
          placed.set(targetId, type === "ADD_RELATIONSHIP");
        }
      }
      // Taken out of the drive but not deleted: it lies nowhere now, so only this history tells.
      for (const [documentId, isHere] of placed) if (!isHere) await this.deleteNode(documentId);
      if ((await this.flushOperationRows(rows)).size > 0) throw new Error("its history could not be written");
      await setHead(this.relationalDb, {
        document_id: this._driveId,
        global_head: head?.global_head ?? 0,
        document_head: Math.max(revision, (missed.at(-1)?.index ?? -1) + 1),
        projection: PROJECTION_VERSION,
        state_at: null,
      });
    });
  }

  /**
   * One document from the reactor instead of from deliveries: the operations
   * the history lacks, the rows of its present state, and its links. Read while
   * nothing else is written, so no newer row is replaced by this one.
   */
  private async readAnew(documentId: string, source: DocumentSource): Promise<void> {
    const [document] = await source.documents([documentId]);
    if (!document) return this.deleteNode(documentId);
    const { documentType, revision, createdAtUtcIso, lastModifiedAtUtcIso } = document.header;
    const global = document.state.global;
    // What the reactor keeps back isn't the index's to show.
    if (!global) return;
    const isSource = documentType === SOURCE_DOCUMENT_TYPE;
    if (!isSource && !isIndexedDocumentType(documentType)) return;

    // A version older than the heads took a document's rows and history away and left its head.
    const known = await this.relationalDb
      .selectFrom(isSource ? "graph_sources" : "graph_nodes")
      .select("document_id")
      .where("document_id", "=", documentId)
      .executeTakeFirst();
    const head = known && (await headOf(this.relationalDb, documentId));
    const next = { global: revision?.global ?? 0, document: revision?.document ?? 0 };
    const missed: OperationWithContext[] = [];
    for (const scope of isSource ? (["global"] as const) : (["document", "global"] as const)) {
      const from = head?.[`${scope}_head`] ?? 0;
      if (from >= next[scope]) continue;
      for (const operation of await source.operations(documentId, scope, from)) {
        // One that came since the document was read is delivered, too.
        if (operation.index < next[scope]) missed.push(entryOf(operation, documentId, documentType, scope));
      }
    }

    const rows: PendingOperationRow[] = [];
    for (const entry of missed) {
      const { type } = entry.operation.action;
      if (RELATIONSHIP_ACTIONS.has(type)) await this.enqueueLinkActivity(rows, entry);
      else if (!isSource || RECORDED_SOURCE_ACTIONS.has(type)) this.enqueueOperationRow(rows, entry);
    }
    if ((await this.flushOperationRows(rows)).size > 0) throw new Error("its history could not be written");

    let stateAt: string | null = null;
    if (isSource) {
      const resultingState = JSON.stringify({ header: document.header, global });
      const last = { timestampUtcMs: lastModifiedAtUtcIso ?? new Date().toISOString() } as StoredOperation;
      const entry = entryOf(last, documentId, documentType, "global", resultingState);
      if ((await this.reconcileSources(new Map([[documentId, entry]]))).size > 0) throw new Error("its row could not be written");
    } else {
      const last = missed.findLast(({ operation }) => !RELATIONSHIP_ACTIONS.has(operation.action.type));
      stateAt = last?.operation.timestampUtcMs ?? (await this.lastChangeOf(documentId)) ?? lastModifiedAtUtcIso ?? new Date().toISOString();
      await this.reconcileNode(documentId, documentType, global, { addedAt: createdAtUtcIso ?? null, updatedAt: stateAt });
      await this.reconcileLinks(documentId, source);
      for (const { operation } of missed) this.openTension(operation);
    }
    await setHead(this.relationalDb, {
      document_id: documentId,
      global_head: next.global,
      document_head: next.document,
      projection: PROJECTION_VERSION,
      state_at: stateAt,
    });
  }

  /** When a document itself last changed, as the history has it: a link from it is no change of it. */
  private async lastChangeOf(documentId: string): Promise<string | undefined> {
    const row = await this.relationalDb
      .selectFrom("graph_operations")
      .select("timestamp")
      .where("document_id", "=", documentId)
      .where("scope", "=", "global")
      .orderBy("index", "desc")
      .limit(1)
      .executeTakeFirst();
    return row?.timestamp;
  }

  /** A document's links as the reactor's relationship index has them. */
  private async reconcileLinks(documentId: string, source: DocumentSource): Promise<void> {
    const db = this.relationalDb;
    const [edges, kept] = await Promise.all([
      outgoingEdges(source.index, documentId, KNOWLEDGE_LINK_TYPES),
      db
        .selectFrom("graph_edges")
        .select(["id", "metadata"])
        .where("source_document_id", "=", documentId)
        .where("link_type", "in", [...KNOWLEDGE_LINK_TYPES])
        .execute(),
    ]);
    const missing = new Map(kept.map((row) => [row.id, row.metadata]));
    for (const { targetId, relationshipType, metadata } of edges) {
      const id = `${documentId}-${targetId}-${relationshipType}`;
      const input = { sourceId: documentId, targetId, relationshipType, metadata };
      if (!missing.has(id)) await this.applyAddRelationship(input);
      else if (missing.get(id) !== serializeEdgeMetadata(normalizeEdgeMetadata(metadata))) {
        await this.applyUpdateRelationship(input, undefined);
      }
      missing.delete(id);
    }
    if (missing.size > 0) await db.deleteFrom("graph_edges").where("id", "in", [...missing.keys()]).execute();
  }

  /** An admin's rerun. The vectors stay: they are kept by the text they stand for. */
  override async clear(): Promise<void> {
    if (!this.recovery) return super.clear();
    await this.exclusively(async () => {
      for (const table of ["graph_heads", "graph_nodes", "graph_sources", "graph_edges", "graph_topics", "graph_operations"] as const) {
        await this.relationalDb.deleteFrom(table).execute();
      }
    });
    await this.recovery.run();
  }

  private async deleteNode(documentId: string): Promise<void> {
    this.embedQueue.delete(documentId);
    try {
      const [, , , , [removed]] = await Promise.all([
        this.relationalDb
          .deleteFrom("graph_sources")
          .where("document_id", "=", documentId)
          .execute(),
        this.relationalDb
          .deleteFrom("graph_heads")
          .where("document_id", "=", documentId)
          .execute(),
        this.relationalDb
          .deleteFrom("graph_topics")
          .where("document_id", "=", documentId)
          .execute(),
        this.relationalDb
          .deleteFrom("graph_edges")
          .where((eb) =>
            eb.or([
              eb("source_document_id", "=", documentId),
              eb("target_document_id", "=", documentId),
            ]),
          )
          .execute(),
        this.relationalDb
          .deleteFrom("graph_nodes")
          .where("document_id", "=", documentId)
          .execute(),
        // Also prune the doc's history rows so the projection doesn't carry
        // ghost data for deleted documents.
        this.relationalDb
          .deleteFrom("graph_operations")
          .where("document_id", "=", documentId)
          .execute(),
      ]);
      deleteEmbedding(this.relationalDb, documentId).catch((err) =>
        console.warn(
          `[GraphIndexer] Embedding delete failed for ${documentId}:`,
          err,
        ),
      );
      // Only when a node was actually indexed. A replay from the beginning of
      // the log re-applies every historical DELETE_NODE / DELETE_DOCUMENT, and
      // logging each no-op buried the boot output in "Deleted node" lines.
      if (Number(removed?.numDeletedRows ?? 0) > 0) {
        console.log(`[GraphIndexer] Deleted node ${documentId}`);
      }
    } catch (err: unknown) {
      console.error(`[GraphIndexer] Error deleting node ${documentId}:`, err);
    }
  }
}

export { graphIndexerFactoryBuilder } from "./factory.js";
