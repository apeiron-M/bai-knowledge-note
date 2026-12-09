/**
 * The change digest's query layer: `createGraphQuery(db).changes()` reads
 * `graph_operations` and the graph context, and hands them to the pure
 * `buildChanges` — so on the same rows the two must agree exactly.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../helpers/create-test-db.js";
import { createGraphQuery } from "../../processors/graph-indexer/query.js";
import { decidingHeavyRows } from "../../processors/graph-indexer/changes-query.js";
import { buildChanges, type OperationRow } from "../../processors/graph-indexer/changes.js";
import { SOURCE_ROW_VERSION } from "../../processors/graph-indexer/source-timeline.js";
import { fixtureContext, loadChangesFixture } from "../fixtures/changes/load.js";
import { T, insertEdge, insertNode, insertOps, insertSource, type TestDb } from "./graph-changes.helpers.js";

describe("graph query: changes()", () => {
  let harness: TestDb;
  beforeEach(async () => {
    harness = await createTestDb();
  });
  afterEach(async () => {
    await harness.cleanup();
  });

  it("returns what buildChanges returns on the same rows (the recorded 2026-11-03 sync)", async () => {
    const f = loadChangesFixture();
    const db = harness.db;
    await insertOps(db, f.rows, "w");
    await insertOps(db, f.baseline, "b");
    // Maps first, with their tier: a fixture node row for the same map carries none.
    for (const m of f.context.mocsByNote) await insertNode(db, m.id, m.title, "bai/moc", `MOC (${m.tier})`);
    for (const n of f.context.nodes) await insertNode(db, n.id, n.title, n.documentType);
    for (const n of f.context.nodes) for (const t of n.topics) await db.insertInto("graph_topics").values({ id: `${n.id}-${t}`, document_id: n.id, name: t, updated_at: T }).execute();
    for (const m of f.context.mocsByNote) {
      await insertEdge(db, m.id, m.noteId, "CORE_IDEA");
    }
    for (const d of f.context.derivedFrom) for (const s of d.sourceIds) await insertEdge(db, d.noteId, s, "DERIVED_FROM");
    for (const e of f.context.edges) if (e.type === "SUPERSEDES") await insertEdge(db, e.source, e.target, e.type, e.reason);
    for (const s of f.context.sources) await insertSource(db, s.id, s.title, s.claimIds, s.addedAt);

    const ids = [...new Set(f.rows.map((r) => r.documentId))].sort();
    const scope = { documentIds: ids };
    // Source folders come from the drive tree (the subgraph passes them in).
    const sourceFolders = new Map(f.context.sources.filter((s) => s.folder).map((s) => [s.id, s.folder as string]));
    const fromDb = await createGraphQuery(db).changes(f.window, scope, { limit: 200, sourceFolders });

    const ctx = fixtureContext();
    const pure = buildChanges(f.rows, f.baseline, ctx, f.window, { scope, limit: 200 });

    expect(fromDb.totals).toEqual(pure.totals);
    expect(fromDb.groups).toEqual(pure.groups);
    expect(fromDb.events).toEqual(pure.events);
    expect(fromDb.totals.revised).toBeGreaterThan(0);
  });

  it("scopes a map to its notes, its child maps' notes and their sources", async () => {
    const db = harness.db;
    await insertNode(db, "m1", "Processors", "bai/moc", "MOC (DOMAIN)");
    await insertNode(db, "m2", "Read models", "bai/moc", "MOC (TOPIC)");
    await insertEdge(db, "m1", "m2", "CHILD_MOC");
    await insertEdge(db, "m1", "n1", "CORE_IDEA");
    await insertEdge(db, "m2", "n2", "CORE_IDEA");
    await insertEdge(db, "n2", "s1", "DERIVED_FROM");
    await insertSource(db, "s1", "Guide", ["n2"], "2026-08-01T00:00:00.000Z");
    await insertSource(db, "s2", "Unrelated", ["n3"], "2026-08-01T00:00:00.000Z");
    for (const id of ["n1", "n2", "n3"]) await insertNode(db, id, id.toUpperCase());
    const at = "2026-11-03T10:00:00.000Z";
    await insertOps(db, [
      { documentId: "n1", documentType: "bai/knowledge-note", operationType: "SET_TITLE", timestamp: at, index: 1, inputJson: '{"title":"N1"}', signerAddress: null },
      { documentId: "n2", documentType: "bai/knowledge-note", operationType: "SET_TITLE", timestamp: at, index: 1, inputJson: '{"title":"N2"}', signerAddress: null },
      { documentId: "n3", documentType: "bai/knowledge-note", operationType: "SET_TITLE", timestamp: at, index: 1, inputJson: '{"title":"N3"}', signerAddress: null },
      { documentId: "s1", documentType: "bai/source", operationType: "INGEST_SOURCE", timestamp: at, index: 4, inputJson: '{"title":"Guide","content":"a"}', signerAddress: null },
      { documentId: "s2", documentType: "bai/source", operationType: "INGEST_SOURCE", timestamp: at, index: 4, inputJson: '{"title":"Unrelated","content":"a"}', signerAddress: null },
    ]);
    const window = { since: "2026-11-03T00:00:00.000Z", until: "2026-11-03T23:59:59.999Z" };
    const d = await createGraphQuery(db).changes(window, { moc: "m1" }, {});
    expect(d.events?.map((e) => e.documentId).sort()).toEqual(["n1", "n2", "s1"]);
    expect(d.scope).toEqual({ moc: "m1" });
    expect(d.groups.map((g) => g.title).sort()).toEqual(["Processors", "Read models"]);
  });

  it("reads a map's baseline from CREATE_MOC, and drops a supersession taken back by a note outside the scope", async () => {
    const db = harness.db;
    await insertNode(db, "m1", "Processors", "bai/moc", "MOC (TOPIC)");
    const op = (documentId: string, documentType: string, operationType: string, input: unknown, timestamp: string): OperationRow => ({ documentId, documentType, operationType, timestamp, index: 0, inputJson: JSON.stringify(input), signerAddress: null });
    await insertOps(db, [
      op("m1", "bai/moc", "CREATE_MOC", { title: "Processors", description: "first words", orientation: "", tier: "TOPIC" }, "2026-08-01T00:00:00.000Z"),
      op("m1", "bai/moc", "UPDATE_DESCRIPTION", { description: "second words" }, "2026-11-03T01:00:00.000Z"),
      op("x", "bai/knowledge-note", "ADD_RELATIONSHIP", { sourceId: "x", targetId: "n1", relationshipType: "SUPERSEDES" }, "2026-11-03T01:00:00.000Z"),
      op("x", "bai/knowledge-note", "REMOVE_RELATIONSHIP", { sourceId: "x", targetId: "n1" }, "2026-11-03T02:00:00.000Z"),
      op("n1", "bai/knowledge-note", "ADD_TOPIC", { name: "t" }, "2026-11-03T03:00:00.000Z"),
    ]);
    const window = { since: "2026-11-03T00:00:00.000Z", until: "2026-11-03T23:59:59.999Z" };
    const d = await createGraphQuery(db).changes(window, { documentIds: ["m1", "n1"] }, {});
    expect(d.events?.map((e) => [e.documentId, e.kind])).toEqual([["m1", "revised"]]);
    expect(d.events?.[0].fields?.description).toEqual({ before: "first words", after: "second words" });
    expect(d.groups.map((g) => g.key)).toEqual(["moc:m1"]);
  });

  it("tells the knowledge story: hub areas, then-titles, archived-at-since, incoming edges, and then vs now for q", async () => {
    const db = harness.db;
    const node = async (id: string, title: string, documentType: string, extra: { noteType?: string; status?: string; description?: string; addedAt?: string } = {}) =>
      db
        .insertInto("graph_nodes")
        .values({
          id,
          document_id: id,
          title,
          description: extra.description ?? null,
          note_type: extra.noteType ?? null,
          status: extra.status ?? (documentType === "bai/moc" ? "MOC" : "CANONICAL"),
          content: null,
          author: null,
          source_origin: null,
          created_at: null,
          added_at: extra.addedAt ?? "2026-08-01T00:00:00.000Z",
          updated_at: T,
          document_type: documentType,
        })
        .execute();
    await node("hub", "Powerhouse", "bai/moc", { noteType: "MOC (HUB)" });
    await node("a1", "Processors", "bai/moc", { noteType: "MOC (DOMAIN)" });
    await node("m1", "Delivery", "bai/moc", { noteType: "MOC (TOPIC)" });
    await node("n1", "Delivery is at-least-once, with a crash gap", "bai/knowledge-note");
    await node("n2", "Processors poll", "bai/knowledge-note", { status: "ARCHIVED" });
    await node("n3", "Processors checkpoint per batch", "bai/knowledge-note", { addedAt: "2026-11-03T05:00:00.000Z", description: "gist" });
    await node("n4", "Other", "bai/knowledge-note");
    await insertEdge(db, "hub", "a1", "CHILD_MOC");
    await insertEdge(db, "a1", "m1", "CHILD_MOC");
    await insertEdge(db, "m1", "n1", "CORE_IDEA");
    await insertEdge(db, "a1", "n2", "CORE_IDEA");
    await insertEdge(db, "m1", "n3", "CORE_IDEA");
    await insertEdge(db, "n4", "n3", "RELATES_TO");
    const op = (documentId: string, operationType: string, input: unknown, timestamp: string, index = 0): OperationRow => ({ documentId, documentType: "bai/knowledge-note", operationType, timestamp, index, inputJson: JSON.stringify(input), signerAddress: null });
    await insertOps(db, [
      op("n1", "SET_TITLE", { title: "Delivery is exactly once, in order" }, "2026-08-01T00:00:00.000Z", 2),
      op("n2", "ARCHIVE_NOTE", {}, "2026-10-01T00:00:00.000Z", 3),
      op("n1", "SET_TITLE", { title: "Delivery is at-least-once, with a crash gap" }, "2026-11-03T01:00:00.000Z", 5),
      op("n3", "CREATE_DOCUMENT", {}, "2026-11-03T05:00:00.000Z", 0),
    ]);
    const window = { since: "2026-11-03T00:00:00.000Z", until: "2026-11-03T23:59:59.999Z" };
    const d = await createGraphQuery(db).changes(window, {}, {});
    expect(d.thenVsNow).toBeUndefined();
    expect(d.story?.growth).toMatchObject({ notesThen: 2, notesNow: 3 });
    expect(d.story?.areas).toEqual([
      {
        id: "a1",
        title: "Processors",
        notesThen: 1,
        notesNow: 2,
        newCount: 1,
        changedCount: 1,
        retiredCount: 0,
        mergedCount: 0,
        newClaims: [{ documentId: "n3", claim: "Processors checkpoint per batch", gist: "gist" }],
        changedClaims: [
          {
            documentId: "n1",
            then: { claim: "Delivery is exactly once, in order", gist: null },
            now: { claim: "Delivery is at-least-once, with a crash gap", gist: null },
            why: null,
          },
        ],
        retiredClaims: [],
      },
    ]);

    const q = await createGraphQuery(db).changes(window, { q: "processor delivery", documentIds: ["n1", "n2", "n3"] }, {});
    expect(q.thenVsNow).toEqual({
      then: [{ documentId: "n1", claim: "Delivery is exactly once, in order", gist: null }],
      now: [
        { documentId: "n3", claim: "Processors checkpoint per batch", gist: "gist" },
        { documentId: "n1", claim: "Delivery is at-least-once, with a crash gap", gist: null },
      ],
      unchanged: [],
    });
  });

  it("reads a created note's first recorded state and the revision lines added since, and its area's source versions", async () => {
    const db = harness.db;
    await insertNode(db, "hub", "Powerhouse", "bai/moc", "MOC (HUB)");
    await insertNode(db, "a1", "Processors", "bai/moc", "MOC (DOMAIN)");
    await insertNode(db, "n1", "Delivery is at-least-once, with a crash gap");
    await insertEdge(db, "hub", "a1", "CHILD_MOC");
    await insertEdge(db, "a1", "n1", "CORE_IDEA");
    await insertEdge(db, "n1", "s1", "DERIVED_FROM");
    const op = (operationType: string, input: unknown, timestamp: string, index: number): OperationRow => ({ documentId: "n1", documentType: "bai/knowledge-note", operationType, timestamp, index, inputJson: JSON.stringify(input), signerAddress: null });
    await insertOps(db, [
      op("CREATE_DOCUMENT", {}, "2026-09-02T10:00:00.000Z", 0),
      op("SET_TITLE", { title: "Delivery is exactly once, in order" }, "2026-09-02T10:00:05.000Z", 1),
      op("SET_CONTENT", { content: "body\n\n## Revision history\n- v6.2.2-dev.74 (2026-09-02): first" }, "2026-09-02T10:00:06.000Z", 2),
      op("SET_TITLE", { title: "Delivery is at-least-once, with a crash gap" }, "2026-11-03T10:00:00.000Z", 3),
      op("SET_CONTENT", { content: "body2\n\n## Revision history\n- v6.2.2-dev.74 (2026-09-02): first\n- v6.2.3-dev.91 (2026-11-03): outbox replays" }, "2026-11-03T10:00:01.000Z", 4),
    ]);
    const ingest = (id: string, timestamp: string, ref: string, index: number) => ({
      id, document_id: "s1", document_type: "bai/source", operation_type: "INGEST_SOURCE", timestamp, index, scope: "global",
      summary: `Ingested “Processors (guide)” (${ref})`, input_json: JSON.stringify({ title: "Processors (guide)", content: "x", method: `sha256:abc git:${ref}` }),
      signer_address: null, signer_app: null, signer_key: null, signature: null,
    });
    await db.insertInto("graph_operations").values([
      ingest("i1", "2026-09-02T09:00:00.000Z", "v6.2.2-dev.74", 0),
      ingest("i2", "2026-11-03T09:00:00.000Z", "v6.2.3-dev.91+e0f277d", 1),
    ]).execute();
    const d = await createGraphQuery(db).changes({ since: "2026-09-01T00:00:00.000Z", until: "2026-11-04T00:00:00.000Z" }, {}, {});
    const area = d.story?.areas.find((a) => a.id === "a1");
    expect(area?.changedClaims).toEqual([
      {
        documentId: "n1",
        then: { claim: "Delivery is exactly once, in order", gist: null },
        now: { claim: "Delivery is at-least-once, with a crash gap", gist: null },
        why: "v6.2.3-dev.91 (2026-11-03): outbox replays",
        thenAt: "2026-09-02T10:00:05.000Z",
      },
    ]);
    expect(area?.newClaims.map((c) => c.documentId)).toEqual(["n1"]);
    expect(area?.versions).toEqual({ first: "v6.2.2-dev.74", now: "v6.2.3-dev.91+e0f277d" });
  });

  it("reads an area's source versions from the ingestion's method when its summary carries no ref (review B, M4)", async () => {
    const db = harness.db;
    await insertNode(db, "hub", "Powerhouse", "bai/moc", "MOC (HUB)");
    await insertNode(db, "a1", "Processors", "bai/moc", "MOC (DOMAIN)");
    await insertNode(db, "n1", "Delivery is at-least-once");
    await insertEdge(db, "hub", "a1", "CHILD_MOC");
    await insertEdge(db, "a1", "n1", "CORE_IDEA");
    await insertEdge(db, "n1", "s1", "DERIVED_FROM");
    await insertEdge(db, "n1", "s2", "DERIVED_FROM");
    const op = (operationType: string, input: unknown, timestamp: string, index: number, documentId = "n1", documentType = "bai/knowledge-note"): OperationRow => ({ documentId, documentType, operationType, timestamp, index, inputJson: JSON.stringify(input), signerAddress: null });
    // insertOps writes no summary: the ref is only in the input's method.
    await insertOps(db, [
      op("SET_TITLE", { title: "Delivery is exactly once" }, "2026-08-01T00:00:00.000Z", 0),
      op("SET_TITLE", { title: "Delivery is at-least-once" }, "2026-11-03T10:00:00.000Z", 1),
      op("INGEST_SOURCE", { title: "Guide", content: "x", method: "sha256:abc git:v6.2.2-dev.74" }, "2026-08-01T00:00:00.000Z", 0, "s1", "bai/source"),
      op("INGEST_SOURCE", { title: "Guide", content: "y", method: "git:v6.2.3-dev.91 sha256:def" }, "2026-11-03T09:00:00.000Z", 1, "s1", "bai/source"),
      // A source untouched in the window: its input was never read, so the ref comes from SQL.
      op("INGEST_SOURCE", { title: "Old guide", content: "z", method: "git:v6.2.1" }, "2026-07-01T00:00:00.000Z", 0, "s2", "bai/source"),
    ]);
    const d = await createGraphQuery(db).changes({ since: "2026-09-01T00:00:00.000Z", until: "2026-11-04T00:00:00.000Z" }, {}, {});
    expect(d.story?.areas.find((a) => a.id === "a1")?.versions).toEqual({ first: "v6.2.1", now: "v6.2.3-dev.91" });
  });

  it("reads no body for a created note whose later title/description writes leave its first recorded claim as it was (review B, I5)", () => {
    const raw = (id: string, operation_type: string, input: unknown, timestamp: string, index: number) => ({
      id, document_id: "n1", document_type: "bai/knowledge-note", operation_type, timestamp, index, input_json: input === null ? null : JSON.stringify(input), signer_address: null,
    });
    const created = [
      raw("c", "CREATE_DOCUMENT", {}, "2026-09-02T10:00:00.000Z", 0),
      raw("t1", "SET_TITLE", { title: "Delivery is exactly once" }, "2026-09-02T10:00:01.000Z", 1),
      raw("b1", "SET_CONTENT", null, "2026-09-02T10:00:02.000Z", 2),
      raw("b2", "SET_CONTENT", null, "2026-11-03T10:00:00.000Z", 4),
    ];
    // Re-saved with the same title: the claim reads as first recorded, no body decides anything.
    expect(decidingHeavyRows([...created, raw("t2", "SET_TITLE", { title: "Delivery is exactly once" }, "2026-11-03T10:00:01.000Z", 5)])).toEqual([]);
    // Revised: the bodies as first recorded and as now give the revision lines.
    expect(decidingHeavyRows([...created, raw("t2", "SET_TITLE", { title: "Delivery is at-least-once" }, "2026-11-03T10:00:01.000Z", 5)])).toEqual(["b1", "b2"]);
  });


  it("reports the vault's first recorded activity: the earliest operation or added_at (Addendum C2)", async () => {
    const db = harness.db;
    await insertOps(db, [
      { documentId: "n1", documentType: "bai/knowledge-note", operationType: "CREATE_DOCUMENT", timestamp: "2026-09-02T10:00:00.000Z", index: 0, inputJson: "{}", signerAddress: null },
      { documentId: "n1", documentType: "bai/knowledge-note", operationType: "SET_TITLE", timestamp: "2026-11-01T10:00:00.000Z", index: 1, inputJson: '{"title":"A"}', signerAddress: null },
    ]);
    await insertNode(db, "n1", "A");
    await insertNode(db, "n0", "Older, its rows lost");
    await db.updateTable("graph_nodes").set({ added_at: "2026-09-01T08:00:00.000Z" }).where("document_id", "=", "n0").execute();
    const d = await createGraphQuery(db).changes({ since: "2025-09-01T00:00:00.000Z", until: "2026-11-03T23:59:59.999Z" }, {});
    expect(d.window.vaultStart).toBe("2026-09-01T08:00:00.000Z");
    expect(d.story?.growth.from).toBe("2026-09-01T08:00:00.000Z");
  });

  it("lists the hub (depth 0), its areas and their descendant maps with depth, for a query to name a map or the vault", async () => {
    const db = harness.db;
    await insertNode(db, "hub", "Powerhouse", "bai/moc", "MOC (HUB)");
    await insertNode(db, "a1", "Data Processing and CQRS", "bai/moc", "MOC (DOMAIN)");
    await insertNode(db, "m1", "Processors", "bai/moc", "MOC (TOPIC)");
    await insertNode(db, "x", "Loose map", "bai/moc", "MOC (TOPIC)");
    await insertEdge(db, "hub", "a1", "CHILD_MOC");
    await insertEdge(db, "a1", "m1", "CHILD_MOC");
    await insertEdge(db, "m1", "a1", "CHILD_MOC"); // a cycle is walked once
    const maps = await createGraphQuery(db).changeMaps();
    expect(maps).toEqual([
      { id: "hub", title: "Powerhouse", depth: 0, area: null },
      { id: "a1", title: "Data Processing and CQRS", depth: 1, area: "a1" },
      { id: "m1", title: "Processors", depth: 2, area: "a1" },
    ]);
  });

  it("gives each map its top-level area, and each map's notes through its whole subtree (Addendum C1c)", async () => {
    const db = harness.db;
    await insertNode(db, "hub", "Powerhouse", "bai/moc", "MOC (HUB)");
    await insertNode(db, "a1", "Document Model System", "bai/moc", "MOC (DOMAIN)");
    await insertNode(db, "m1", "Attachments", "bai/moc", "MOC (TOPIC)");
    await insertNode(db, "m2", "Attachment hashing", "bai/moc", "MOC (TOPIC)");
    for (const id of ["n1", "n2", "n3"]) await insertNode(db, id, id);
    await insertEdge(db, "hub", "a1", "CHILD_MOC");
    await insertEdge(db, "a1", "m1", "CHILD_MOC");
    await insertEdge(db, "m1", "m2", "CHILD_MOC");
    await insertEdge(db, "m2", "m1", "CHILD_MOC"); // a cycle is walked once
    await insertEdge(db, "a1", "n1", "CORE_IDEA");
    await insertEdge(db, "m1", "n2", "CORE_IDEA");
    await insertEdge(db, "m2", "n3", "CORE_IDEA");
    const query = createGraphQuery(db);
    const maps = await query.changeMaps();
    expect(maps.find((m) => m.id === "m1")).toEqual({ id: "m1", title: "Attachments", depth: 2, area: "a1" });
    expect(maps.find((m) => m.id === "m2")).toMatchObject({ depth: 3, area: "a1" });
    const notes = await query.changeMapNotes(["a1", "m1", "m2"]);
    expect([...(notes.get("a1") ?? [])].sort()).toEqual(["n1", "n2", "n3"]);
    expect([...(notes.get("m1") ?? [])].sort()).toEqual(["n2", "n3"]);
    expect([...(notes.get("m2") ?? [])].sort()).toEqual(["n2", "n3"]);
  });

  it("scopes several areas at once: the union of their subtrees and their sources (Addendum C1)", async () => {
    const db = harness.db;
    for (const [id, title] of [["a1", "Reactor and Drives"], ["a2", "Reactor Sync"], ["a3", "Pricing"]]) await insertNode(db, id, title, "bai/moc", "MOC (DOMAIN)");
    for (const id of ["n1", "n2", "n3"]) await insertNode(db, id, id);
    await insertEdge(db, "a1", "n1", "CORE_IDEA");
    await insertEdge(db, "a2", "n2", "CORE_IDEA");
    await insertEdge(db, "a3", "n3", "CORE_IDEA");
    await insertOps(db, ["n1", "n2", "n3"].map((id, i) => ({ documentId: id, documentType: "bai/knowledge-note", operationType: "SET_TITLE", timestamp: "2026-11-02T10:00:00.000Z", index: i, inputJson: `{"title":"${id}!"}`, signerAddress: null })));
    const d = await createGraphQuery(db).changes({ since: "2026-11-01T00:00:00.000Z", until: "2026-11-03T23:59:59.999Z" }, { q: "reactor", mocs: ["a1", "a2"] });
    expect((d.events ?? []).map((e) => e.documentId).sort()).toEqual(["n1", "n2"]);
  });

  it("orders the story inside a q scope by the query's hits, passed as rank, and never echoes it (Addendum D2)", async () => {
    const db = harness.db;
    await insertNode(db, "hub", "Hub", "bai/moc", "MOC (HUB)");
    await insertNode(db, "a1", "Reactor and Drives", "bai/moc", "MOC (DOMAIN)");
    await insertEdge(db, "hub", "a1", "CHILD_MOC");
    for (const id of ["n1", "n2", "n3"]) {
      await insertNode(db, id, `${id} now`);
      await insertEdge(db, "a1", id, "CORE_IDEA");
    }
    await insertOps(db, ["n1", "n2", "n3"].flatMap((id, i) => [
      { documentId: id, documentType: "bai/knowledge-note", operationType: "SET_TITLE", timestamp: "2026-10-01T10:00:00.000Z", index: 2 * i, inputJson: `{"title":"${id} then"}`, signerAddress: null },
      { documentId: id, documentType: "bai/knowledge-note", operationType: "SET_TITLE", timestamp: "2026-11-02T10:00:00.000Z", index: 2 * i + 1, inputJson: `{"title":"${id} now"}`, signerAddress: null },
    ]));
    const scope = { q: "reactor", mocs: ["a1"], rank: ["n3", "n1"] };
    const d = await createGraphQuery(db).changes({ since: "2026-11-01T00:00:00.000Z", until: "2026-11-03T23:59:59.999Z" }, scope);
    expect(d.story?.areas[0].changedClaims.map((c) => c.documentId)).toEqual(["n3", "n1", "n2"]);
    expect(d.scope).toBe(scope);
  });

  it("matches sources by title, provenance URL or folder path, any case, and scopes to them and their notes (Addendum C1b)", async () => {
    const db = harness.db;
    const source = (id: string, title: string, url: string | null, claimIds: string[]) =>
      db
        .insertInto("graph_sources")
        .values({ document_id: id, row_json: JSON.stringify({ id, title, url, claimIds, addedAt: T }), revision: 1, version: SOURCE_ROW_VERSION, updated_at: T })
        .execute();
    await source("s1", "packages/reactor/README.md", "https://github.com/powerhouse-inc/powerhouse/blob/main/packages/reactor/README.md", ["n1"]);
    await source("s2", "Connect guide", null, []);
    await source("s3", "Pricing call", "https://meet.example/pricing", ["n3"]);
    for (const id of ["n1", "n2", "n3"]) await insertNode(db, id, id);
    await insertEdge(db, "n2", "s2", "DERIVED_FROM");
    const query = createGraphQuery(db);
    const folders = new Map([["s2", "/sources/Powerhouse-Inc/powerhouse"]]);
    expect(await query.changeSources("POWERHOUSE-INC/powerhouse", folders)).toEqual(["s1", "s2"]);
    expect(await query.changeSources("connect GUIDE", folders)).toEqual(["s2"]);
    expect(await query.changeSources("  ", folders)).toEqual([]);
    await insertOps(db, ["n1", "n2", "n3"].map((id, i) => ({ documentId: id, documentType: "bai/knowledge-note", operationType: "SET_TITLE", timestamp: "2026-11-02T10:00:00.000Z", index: i, inputJson: `{"title":"${id}!"}`, signerAddress: null })));
    const d = await query.changes({ since: "2026-11-01T00:00:00.000Z", until: "2026-11-03T23:59:59.999Z" }, { sources: ["s1", "s2"] });
    // n1 through s1's extractedClaims, n2 through its DERIVED_FROM edge; n3 is another source's.
    expect((d.events ?? []).map((e) => e.documentId).sort()).toEqual(["n1", "n2"]);
    expect(d.thenVsNow).toBeDefined();
  });
});
