/**
 * The reactor as the graph index sees it: documents, their operations and the
 * relationships between them, with every read counted. What happens is also
 * handed back as the deliveries the host would make of it.
 */
import type { OperationWithContext } from "@powerhousedao/shared/document-model";
import { DocumentSource, type StoredDocument } from "../../processors/graph-indexer/catch-up.js";
import type { RelationshipIndex, RelationshipRow } from "../../processors/graph-indexer/containment.js";

export const DRIVE_TYPE = "powerhouse/document-drive";
const NOTE_TYPE = "bai/knowledge-note";

type Stored = {
  type: string;
  global: Record<string, unknown>;
  createdAt: string;
  operations: Record<"global" | "document", OperationWithContext["operation"][]>;
};

export class FakeReactor implements RelationshipIndex {
  readonly documents = new Map<string, Stored>();
  edges: RelationshipRow[] = [];
  readonly reads = { documents: 0, headers: 0, operations: 0, edges: 0 };
  private clock = Date.parse("2026-09-01T00:00:00.000Z");
  private ordinal = 0;

  /** As `module.read` has it; the index is a field of the in-process client. */
  readonly client = {
    documentIndexer: this as RelationshipIndex,
    get: (id: string): Promise<unknown> => Promise.resolve(this.stored(id)),
    getMany: (ids: string[], view?: { scopes?: string[] }): Promise<StoredDocument[]> => {
      const light = view?.scopes?.includes("global") === false;
      if (light) this.reads.headers += 1;
      else this.reads.documents += ids.length;
      const found = ids.filter((id) => this.documents.has(id)).map((id) => this.stored(id));
      return Promise.resolve(light ? found.map(({ header }) => ({ header, state: {} })) : found);
    },
    getOperations: (
      id: string,
      view?: { scopes?: string[] },
      filter?: { sinceRevision?: number },
      paging?: { cursor: string; limit: number },
    ) => {
      this.reads.operations += 1;
      const all = this.documents
        .get(id)!
        .operations[view!.scopes![0] as "global" | "document"].filter((o) => o.index >= (filter?.sinceRevision ?? 0));
      const start = Number(paging?.cursor || 0);
      const end = start + (paging?.limit ?? 100);
      return Promise.resolve({ results: all.slice(start, end), nextCursor: end < all.length ? String(end) : undefined });
    },
  };
  readonly source = new DocumentSource(this.client, this);

  getIncoming = (id: string, types?: string[]) => {
    this.reads.edges += 1;
    return Promise.resolve({ results: this.edges.filter((e) => e.targetId === id && (!types || types.includes(e.relationshipType))) });
  };
  getOutgoing = (id: string, types?: string[], paging?: { cursor: string; limit: number }) => {
    this.reads.edges += 1;
    const all = this.edges.filter((e) => e.sourceId === id && (!types || types.includes(e.relationshipType)));
    const start = Number(paging?.cursor || 0);
    const end = start + (paging?.limit ?? 100);
    return Promise.resolve({ results: all.slice(start, end), nextCursor: end < all.length ? String(end) : undefined });
  };

  resetReads(): void {
    Object.assign(this.reads, { documents: 0, headers: 0, operations: 0, edges: 0 });
  }

  private stored(id: string): StoredDocument {
    const { type, global, createdAt, operations } = this.documents.get(id)!;
    return {
      header: {
        id,
        documentType: type,
        createdAtUtcIso: createdAt,
        lastModifiedAtUtcIso: [...operations.global, ...operations.document].map((o) => o.timestampUtcMs).sort().at(-1),
        revision: { global: operations.global.length, document: operations.document.length },
      },
      state: { global: structuredClone(global) },
    };
  }

  private apply(id: string, scope: "global" | "document", type: string, input: unknown): OperationWithContext {
    const document = this.documents.get(id)!;
    const at = new Date((this.clock += 60_000)).toISOString();
    const operations = document.operations[scope];
    const operation = {
      id: `${id}-${scope}-${operations.length}`,
      index: operations.length,
      skip: 0,
      hash: "h",
      timestampUtcMs: at,
      action: { id: `a-${this.ordinal}`, type, input, scope, timestampUtcMs: at },
    } as unknown as OperationWithContext["operation"];
    operations.push(operation);
    const { header, state } = this.stored(id);
    return {
      operation,
      context: {
        documentId: id,
        documentType: document.type,
        scope,
        branch: "main",
        ordinal: (this.ordinal += 1),
        resultingState: JSON.stringify({ header, ...state }),
      },
    };
  }

  private empty(id: string, type: string): void {
    this.documents.set(id, {
      type,
      global: {},
      createdAt: new Date(this.clock + 60_000).toISOString(),
      operations: { global: [], document: [] },
    });
  }

  drive(id: string): OperationWithContext[] {
    this.empty(id, DRIVE_TYPE);
    return [this.apply(id, "document", "CREATE_DOCUMENT", { documentId: id })];
  }

  create(driveId: string | null, id: string, type = NOTE_TYPE): OperationWithContext[] {
    this.empty(id, type);
    const created = [this.apply(id, "document", "CREATE_DOCUMENT", { documentId: id })];
    return driveId === null ? created : [...created, this.link(driveId, id, "child")];
  }

  /** A change of the state, e.g. of the title. */
  change(id: string, global: Record<string, unknown>, type = "SET_TITLE"): OperationWithContext {
    const document = this.documents.get(id)!;
    document.global = { ...document.global, ...global };
    return this.apply(id, "global", type, global);
  }

  link(sourceId: string, targetId: string, relationshipType: string, metadata?: unknown): OperationWithContext {
    this.edges.push({ sourceId, targetId, relationshipType, metadata });
    return this.apply(sourceId, "document", "ADD_RELATIONSHIP", { sourceId, targetId, relationshipType, metadata });
  }

  unlink(sourceId: string, targetId: string, relationshipType: string): OperationWithContext {
    this.edges = this.edges.filter((e) => !(e.sourceId === sourceId && e.targetId === targetId && e.relationshipType === relationshipType));
    return this.apply(sourceId, "document", "REMOVE_RELATIONSHIP", { sourceId, targetId, relationshipType });
  }

  delete(id: string): OperationWithContext {
    const deleted = this.apply(id, "document", "DELETE_DOCUMENT", { documentId: id });
    this.documents.delete(id);
    this.edges = this.edges.filter((e) => e.sourceId !== id && e.targetId !== id);
    return deleted;
  }
}
