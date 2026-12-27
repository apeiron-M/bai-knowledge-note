import type { IRelationalDb } from "@powerhousedao/shared/processors";
import { sql } from "kysely";
import { seedHeads } from "./heads.js";
import { normalizeTimestamp } from "./operation-row.js";

export async function up(db: IRelationalDb<any>): Promise<void> {
  await db.schema
    .createTable("graph_nodes")
    .addColumn("id", "varchar(255)", (col) => col.primaryKey())
    .addColumn("document_id", "varchar(255)", (col) => col.notNull().unique())
    .addColumn("title", "varchar(1024)")
    .addColumn("description", "text")
    .addColumn("note_type", "varchar(255)")
    .addColumn("status", "varchar(50)")
    .addColumn("updated_at", "varchar(50)", (col) => col.notNull())
    .ifNotExists()
    .execute();

  await db.schema
    .createTable("graph_edges")
    .addColumn("id", "varchar(255)", (col) => col.primaryKey())
    .addColumn("source_document_id", "varchar(255)", (col) => col.notNull())
    .addColumn("target_document_id", "varchar(255)", (col) => col.notNull())
    .addColumn("link_type", "varchar(100)")
    .addColumn("target_title", "varchar(1024)")
    .addColumn("updated_at", "varchar(50)", (col) => col.notNull())
    .ifNotExists()
    .execute();

  // Indexes for query performance
  await db.schema
    .createIndex("idx_graph_edges_source")
    .on("graph_edges")
    .column("source_document_id")
    .ifNotExists()
    .execute();

  await db.schema
    .createIndex("idx_graph_edges_target")
    .on("graph_edges")
    .column("target_document_id")
    .ifNotExists()
    .execute();

  await db.schema
    .createIndex("idx_graph_nodes_status")
    .on("graph_nodes")
    .column("status")
    .ifNotExists()
    .execute();

  // --- Phase 1: topics, content, provenance ---

  // Add new columns to graph_nodes (idempotent via IF NOT EXISTS)
  for (const col of ["content", "author", "source_origin", "created_at"]) {
    await db.schema
      .alterTable("graph_nodes")
      .addColumn(col, col === "content" ? "text" : "varchar(1024)", (c) =>
        c.ifNotExists(),
      )
      .execute();
  }

  // Create graph_topics table
  await db.schema
    .createTable("graph_topics")
    .addColumn("id", "varchar(255)", (col) => col.primaryKey())
    .addColumn("document_id", "varchar(255)", (col) => col.notNull())
    .addColumn("name", "varchar(512)", (col) => col.notNull())
    .addColumn("updated_at", "varchar(50)", (col) => col.notNull())
    .ifNotExists()
    .execute();

  await db.schema
    .createIndex("idx_graph_topics_document_id")
    .on("graph_topics")
    .column("document_id")
    .ifNotExists()
    .execute();

  await db.schema
    .createIndex("idx_graph_topics_name")
    .on("graph_topics")
    .column("name")
    .ifNotExists()
    .execute();

  // --- Operation history ---

  await db.schema
    .createTable("graph_operations")
    .addColumn("id", "varchar(255)", (col) => col.primaryKey())
    .addColumn("document_id", "varchar(255)", (col) => col.notNull())
    .addColumn("operation_type", "varchar(100)", (col) => col.notNull())
    .addColumn("timestamp", "varchar(50)", (col) => col.notNull())
    .addColumn("index", "integer", (col) => col.notNull())
    .addColumn("scope", "varchar(20)", (col) => col.notNull())
    .addColumn("summary", "text")
    .addColumn("input_json", "text")
    .addColumn("signer_address", "varchar(255)")
    .addColumn("signer_app", "varchar(255)")
    .ifNotExists()
    .execute();

  await db.schema
    .createIndex("idx_graph_ops_doc")
    .on("graph_operations")
    .column("document_id")
    .ifNotExists()
    .execute();

  await db.schema
    .createIndex("idx_graph_ops_timestamp")
    .on("graph_operations")
    .column("timestamp")
    .ifNotExists()
    .execute();

  await db.schema
    .createIndex("idx_graph_ops_type")
    .on("graph_operations")
    .column("operation_type")
    .ifNotExists()
    .execute();

  // Add signer columns to graph_operations (idempotent)
  for (const col of ["signer_address", "signer_app", "signer_key"]) {
    await db.schema
      .alterTable("graph_operations")
      .addColumn(col, "varchar(255)", (c) => c.ifNotExists())
      .execute();
  }
  // The full signature tuple. `text`, not varchar: a tuple is ~300 chars
  // today and the format is the reactor's to grow.
  await db.schema
    .alterTable("graph_operations")
    .addColumn("signature", "text", (c) => c.ifNotExists())
    .execute();

  // --- Operation kind ---
  //
  // Which document type each history row belongs to, so the change digest
  // can tell sources (recorded since change history; never graph nodes) from
  // notes without a join that a source would fail. Rows that predate the
  // column take their node's type, or `bai/source` when the document is a
  // source; link rows belong to their edge's source note, which is a node.
  await db.schema
    .alterTable("graph_operations")
    .addColumn("document_type", "varchar(64)", (col) => col.ifNotExists())
    .execute();
  await db.schema
    .createIndex("idx_graph_ops_type_ts")
    .on("graph_operations")
    .columns(["document_type", "timestamp"])
    .ifNotExists()
    .execute();

  // --- Edge metadata ---
  //
  // The reactor stores an opaque jsonb per relationship; the vault reads
  // `reason` / `confidence` out of it (edge-metadata.ts). Kept as text here
  // so the projection has no dialect-specific column type.
  await db.schema
    .alterTable("graph_edges")
    .addColumn("metadata", "text", (c) => c.ifNotExists())
    .execute();

  // --- Document kind ---
  //
  // `document_type` lets consumers separate knowledge (notes, MoCs, research
  // claims) from the meta-documents indexed alongside them (tensions,
  // observations). Rows that predate the column are backfilled from the only
  // signal they carry: the MoC status sentinel. Everything else in a
  // pre-existing projection was a knowledge note, because nothing else was
  // indexed before this column existed.
  await db.schema
    .alterTable("graph_nodes")
    .addColumn("document_type", "varchar(100)", (c) => c.ifNotExists())
    .execute();
  await db
    .updateTable("graph_nodes")
    .set({
      document_type: sql`case when status = 'MOC' then 'bai/moc' else 'bai/knowledge-note' end`,
    })
    .where("document_type", "is", null)
    .execute();
  await db.schema
    .createIndex("idx_graph_nodes_document_type")
    .on("graph_nodes")
    .column("document_type")
    .ifNotExists()
    .execute();

  // When the document entered the vault: its header's createdAtUtcIso.
  // `created_at` is when it was written (provenance) — weeks earlier for an
  // imported note — so the source timeline needs both. Rows that predate the
  // column stay null until their next operation or a reindex: nothing in the
  // index knows the header's time.
  await db.schema
    .alterTable("graph_nodes")
    .addColumn("added_at", "varchar(50)", (col) => col.ifNotExists())
    .execute();
  // Rows that predate the column: the document's first recorded operation is
  // the best the index knows of when it arrived. Its next operation replaces
  // the estimate with the header's own time (the live write keeps the
  // earliest), as does a reindex. Only nulls are touched, and only ISO times
  // are trusted — anything else would not sort with them.
  await db
    .updateTable("graph_nodes")
    .set((eb) => ({
      added_at: eb
        .selectFrom("graph_operations")
        .select((o) => o.fn.min<string>("graph_operations.timestamp").as("first"))
        .whereRef("graph_operations.document_id", "=", "graph_nodes.document_id")
        .where("graph_operations.timestamp", "like", "____-__-__T%"),
    }))
    .where("added_at", "is", null)
    .execute();

  // A small row per source document — see `GraphSource` in schema.ts.
  await db.schema
    .createTable("graph_sources")
    .ifNotExists()
    .addColumn("document_id", "varchar(255)", (col) => col.primaryKey())
    .addColumn("row_json", "text", (col) => col.notNull())
    .addColumn("revision", "integer", (col) => col.notNull().defaultTo(-1))
    .addColumn("version", "integer", (col) => col.notNull().defaultTo(1))
    .addColumn("updated_at", "varchar(50)", (col) => col.notNull())
    .execute();
  for (const [name, fallback] of [["revision", -1], ["version", 1]] as const) {
    await db.schema
      .alterTable("graph_sources")
      .addColumn(name, "integer", (col) => col.notNull().defaultTo(fallback).ifNotExists())
      .execute();
  }

  // Backfill `graph_operations.document_type` (see "Operation kind" above).
  // Only nulls are touched, so this costs one pass the first time and an
  // index probe afterwards.
  await db
    .updateTable("graph_operations")
    .set((eb) => ({
      document_type: eb
        .selectFrom("graph_nodes")
        .select("graph_nodes.document_type")
        .whereRef("graph_nodes.document_id", "=", "graph_operations.document_id"),
    }))
    .where("document_type", "is", null)
    .execute();
  await db
    .updateTable("graph_operations")
    .set({ document_type: "bai/source" })
    .where("document_type", "is", null)
    .where((eb) =>
      eb.exists(
        eb
          .selectFrom("graph_sources")
          .select("graph_sources.document_id")
          .whereRef("graph_sources.document_id", "=", "graph_operations.document_id"),
      ),
    )
    .execute();

  // Repair history ids written before change history. The reactor numbers
  // each scope separately, and every operation used to be stored under
  // `<doc>-<index>`: a document's document-scope CREATE_DOCUMENT (0) and
  // UPGRADE_DOCUMENT (1) took the ids of its first two global operations,
  // which `onConflict doNothing` then dropped. Non-global rows now live under
  // `<doc>-<scope>-<index>` (operation-row.ts, and link rows always did), so
  // move the old ones there — freeing the global ids for the backfill
  // (`knowledgeGraphBackfillSourceHistory(all: true)`) to fill. A row whose
  // scoped twin already exists (a replay after the change wrote it) is a
  // duplicate and goes. Afterwards no row matches, so a second run is a scan
  // that changes nothing.
  // (Query builder, not raw SQL: a namespaced db qualifies the tables it sees.)
  await db
    .deleteFrom("graph_operations as o")
    .where("o.scope", "is not", null)
    .where("o.scope", "<>", "global")
    .where("o.id", "=", sql<string>`o.document_id || '-' || o."index"`)
    .where((eb) =>
      eb.exists(
        eb
          .selectFrom("graph_operations as n")
          .select("n.id")
          .where("n.id", "=", sql<string>`o.document_id || '-' || o.scope || '-' || o."index"`),
      ),
    )
    .execute();
  await db
    .updateTable("graph_operations")
    .set({ id: sql<string>`document_id || '-' || scope || '-' || "index"` })
    .where("scope", "is not", null)
    .where("scope", "<>", "global")
    .where("id", "=", sql<string>`document_id || '-' || "index"`)
    .execute();

  // Normalise history timestamps to `toISOString()` form. The column is a
  // varchar the change digest compares as a string, which is time order only
  // when every value has the same shape: an older writer's `…:59Z` (no
  // milliseconds) sorted after `…:59.999Z` and fell out of a window, and an
  // epoch-milliseconds string sorted before every date and landed in the
  // baseline. The live writer normalises (operation-row.ts); this rewrites
  // what is already stored. Unreadable values are left for the digest to skip.
  // After the first run the LIKE matches nothing, so this is one scan.
  const odd = await db
    .selectFrom("graph_operations")
    .select(["id", "timestamp"])
    .where("timestamp", "not like", "____-__-__T__:__:__.___Z")
    .execute();
  for (const row of odd as { id: string; timestamp: string }[]) {
    const fixed = normalizeTimestamp(row.timestamp);
    if (fixed === row.timestamp) continue;
    await db.updateTable("graph_operations").set({ timestamp: fixed }).where("id", "=", row.id).execute();
  }

  // Durable embedding store — replaces the separate memory:// PGlite that
  // lost every vector on restart. Lives in the same per-drive namespace as
  // graph_nodes, so it persists wherever graph_nodes provably persists.
  // Vectors are JSON-encoded float arrays with cosine computed in JS: exact,
  // no pgvector dependency, measured 2.1ms at 521 notes / 25ms at 100k.
  // `model` + `dims` make future model swaps incremental re-embeds.
  await db.schema
    .createTable("note_embeddings")
    .ifNotExists()
    .addColumn("document_id", "varchar(255)", (col) => col.primaryKey())
    .addColumn("embedding", "text", (col) => col.notNull())
    .addColumn("dims", "integer", (col) => col.notNull())
    .addColumn("model", "varchar(255)", (col) => col.notNull())
    .addColumn("content_hash", "varchar(64)", (col) => col.notNull())
    .addColumn("updated_at", "varchar(50)", (col) => col.notNull())
    .execute();

  // - note_embeddings(model, updated_at): the count and latest change that
  //   every semantic search asks for, to know whether its matrix is current.
  // - graph_operations: a document's history, and the latest of one kind of
  //   operation, without sorting all of them.
  // None for graph_edges and graph_nodes beyond those above: a note has few
  // links, a vault few thousand nodes, and an index on `updated_at` would have
  // to be written with every change of a note.
  for (const [name, table, columns] of [
    ["idx_note_embeddings_model_updated", "note_embeddings", ["model", "updated_at"]],
    ["idx_graph_ops_doc_ts_idx", "graph_operations", ["document_id", "timestamp", "index"]],
    ["idx_graph_ops_op_type_ts", "graph_operations", ["operation_type", "timestamp"]],
  ] as const) {
    await db.schema.createIndex(name).on(table).columns([...columns]).ifNotExists().execute();
  }

  // How far the index has come in each document (heads.ts). Seeded once from
  // the history of an index that is older than the table.
  await db.schema
    .createTable("graph_heads")
    .ifNotExists()
    .addColumn("document_id", "varchar(255)", (col) => col.primaryKey())
    .addColumn("global_head", "integer", (col) => col.notNull().defaultTo(0))
    .addColumn("document_head", "integer", (col) => col.notNull().defaultTo(0))
    .addColumn("projection", "integer")
    .addColumn("state_at", "varchar(50)")
    .execute();
  await seedHeads(db);
}

export async function down(db: IRelationalDb<any>): Promise<void> {
  await db.schema.dropTable("graph_heads").ifExists().execute();
  await db.schema.dropTable("graph_sources").ifExists().execute();
  await db.schema.dropTable("note_embeddings").ifExists().execute();
  await db.schema.dropTable("graph_operations").ifExists().execute();
  await db.schema.dropTable("graph_topics").ifExists().execute();
  await db.schema.dropTable("graph_edges").ifExists().execute();
  await db.schema.dropTable("graph_nodes").ifExists().execute();
}
