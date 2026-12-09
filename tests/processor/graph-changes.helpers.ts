/**
 * Rows for the tests of the change digest's query layer: the same inserts for
 * the behaviour tests and for the scale tests, which run in files of their own.
 */
import type { createTestDb } from "../helpers/create-test-db.js";
import type { OperationRow } from "../../processors/graph-indexer/changes.js";
import { SOURCE_ROW_VERSION } from "../../processors/graph-indexer/source-timeline.js";

export type TestDb = Awaited<ReturnType<typeof createTestDb>>;

export const T = "2026-11-01T00:00:00.000Z";

export async function insertOps(db: TestDb["db"], rows: OperationRow[], prefix = "r"): Promise<void> {
  const values = rows.map((r, i) => ({
    id: `${prefix}${i}`,
    document_id: r.documentId,
    document_type: r.documentType,
    operation_type: r.operationType,
    timestamp: r.timestamp,
    index: r.index,
    scope: "global",
    summary: null,
    input_json: r.inputJson,
    signer_address: r.signerAddress,
    signer_app: null,
    signer_key: null,
    signature: null,
  }));
  for (let i = 0; i < values.length; i += 500) await db.insertInto("graph_operations").values(values.slice(i, i + 500)).execute();
}

export async function insertNode(db: TestDb["db"], id: string, title: string, documentType = "bai/knowledge-note", noteType: string | null = null): Promise<void> {
  await db
    .insertInto("graph_nodes")
    .values({
      id,
      document_id: id,
      title,
      description: null,
      note_type: noteType,
      status: documentType === "bai/moc" ? "MOC" : "CANONICAL",
      content: null,
      author: null,
      source_origin: null,
      created_at: null,
      added_at: null,
      updated_at: T,
      document_type: documentType,
    })
    .onConflict((oc) => oc.column("document_id").doNothing())
    .execute();
}

export async function insertEdge(db: TestDb["db"], source: string, target: string, type: string, reason?: string): Promise<void> {
  await db
    .insertInto("graph_edges")
    .values({
      id: `${source}-${target}-${type}`,
      source_document_id: source,
      target_document_id: target,
      link_type: type,
      target_title: null,
      updated_at: T,
      metadata: reason ? JSON.stringify({ reason }) : null,
    })
    .onConflict((oc) => oc.column("id").doNothing())
    .execute();
}

export async function insertSource(db: TestDb["db"], id: string, title: string, claimIds: string[], addedAt: string | null): Promise<void> {
  await db
    .insertInto("graph_sources")
    .values({ document_id: id, row_json: JSON.stringify({ id, title, claimIds, addedAt }), revision: 1, version: SOURCE_ROW_VERSION, updated_at: T })
    .execute();
}
