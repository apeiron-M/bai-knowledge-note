/**
 * The index starts at the present with each version of the package and finds
 * what it has not seen in the documents (catch-up.ts), instead of reading the
 * log of the whole Switchboard again.
 */
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { Kysely } from "kysely";
import { PGlite } from "@electric-sql/pglite";
import { PGliteDialect } from "kysely-pglite-dialect";
import type { IRelationalDb } from "@powerhousedao/shared/processors";
import type { OperationWithContext } from "@powerhousedao/shared/document-model";
import type { DB } from "../../processors/graph-indexer/schema.js";
import { up } from "../../processors/graph-indexer/migrations.js";
import { graphIndexerFactoryBuilder } from "../../processors/graph-indexer/factory.js";
import {
  GraphIndexerProcessor,
  type GraphIndexerOptions,
} from "../../processors/graph-indexer/index.js";
import { FakeReactor } from "./fake-reactor.js";

const generateEmbedding = vi.hoisted(() =>
  vi.fn(() => Promise.resolve([1, 0, 0])),
);
vi.mock("../../processors/graph-indexer/embedder.js", () => ({
  generateEmbedding,
}));

const VAULT = "vault";
const OTHER = "other-vault";
const TABLES = [
  "graph_heads",
  "graph_nodes",
  "graph_edges",
  "graph_topics",
  "graph_sources",
  "graph_operations",
  "note_embeddings",
] as const;

/** One database for the index under test, one for an index that heard of everything. */
let db: Kysely<DB>;
let whole: Kysely<DB>;
let reactor: FakeReactor;

const open = async () => {
  const opened = new Kysely<DB>({ dialect: new PGliteDialect(new PGlite()) });
  await up(opened as unknown as IRelationalDb<DB>);
  return opened;
};

function indexer(
  store: Kysely<DB>,
  options: GraphIndexerOptions = {},
): GraphIndexerProcessor {
  return new GraphIndexerProcessor(
    "ns",
    { documentType: [], scope: [], branch: [], documentId: [] },
    store as unknown as IRelationalDb<DB>,
    VAULT,
    {
      embed: false,
      membership: { driveId: VAULT, client: reactor.client },
      source: reactor.source,
      ...options,
    },
  );
}

/** Everything the index shows, apart from the time a link's row was written. */
async function shown(store: Kysely<DB>) {
  const [nodes, edges, topics, sources, operations, heads] = await Promise.all([
    store.selectFrom("graph_nodes").selectAll().orderBy("id").execute(),
    store.selectFrom("graph_edges").selectAll().orderBy("id").execute(),
    store.selectFrom("graph_topics").selectAll().orderBy("id").execute(),
    store
      .selectFrom("graph_sources")
      .selectAll()
      .orderBy("document_id")
      .execute(),
    store.selectFrom("graph_operations").selectAll().orderBy("id").execute(),
    store
      .selectFrom("graph_heads")
      .select(["document_id", "document_head", "state_at"])
      .orderBy("document_id")
      .execute(),
  ]);
  return {
    nodes,
    edges: edges.map(({ updated_at: _, ...edge }) => edge),
    topics,
    sources,
    operations,
    heads,
  };
}

beforeAll(async () => {
  [db, whole] = await Promise.all([open(), open()]);
}, 120_000);

afterAll(async () => {
  await db.destroy();
  await whole.destroy();
});

beforeEach(async () => {
  for (const store of [db, whole])
    for (const table of TABLES) await store.deleteFrom(table).execute();
  reactor = new FakeReactor();
  generateEmbedding.mockClear();
});

/** A vault with two linked notes and a source, all of it delivered. */
function vault(): OperationWithContext[] {
  return [
    ...reactor.drive(VAULT),
    ...reactor.create(VAULT, "a"),
    reactor.change("a", {
      title: "A",
      description: "about a",
      topics: [{ name: "x" }],
    }),
    ...reactor.create(VAULT, "b"),
    reactor.change("b", { title: "B" }),
    reactor.link("a", "b", "BUILDS_ON", { reason: "it does" }),
    ...reactor.create(VAULT, "s", "bai/source"),
    reactor.change(
      "s",
      { title: "Source", content: "long text" },
      "INGEST_SOURCE",
    ),
  ];
}

describe("what the index missed", () => {
  it("is found in the documents, and the rows are those of an index that heard of everything", async () => {
    const before = vault();
    await indexer(db).onOperations(before);
    const missed = [
      reactor.change("a", { title: "A2" }),
      reactor.change("a", { topics: [{ name: "y" }] }, "ADD_TOPIC"),
      reactor.unlink("a", "b", "BUILDS_ON"),
      reactor.link("b", "a", "RELATES_TO", { reason: "both" }),
      ...reactor.create(VAULT, "c"),
      reactor.change("c", { title: "C" }),
      reactor.link("c", "a", "DERIVED_FROM"),
      reactor.change("s", { status: "EXTRACTED" }, "SET_SOURCE_STATUS"),
      ...reactor.create(VAULT, "gone"),
      reactor.change("gone", { title: "Gone" }),
      reactor.delete("gone"),
      reactor.delete("b"),
    ];
    const reference = indexer(whole, { source: undefined });
    await reference.onOperations(before);
    for (const operation of missed) await reference.onOperations([operation]);

    await indexer(db).recovery!.run();

    const [found, expected] = [await shown(db), await shown(whole)];
    expect(found.nodes).toEqual(expected.nodes);
    expect(found.edges).toEqual(expected.edges);
    expect(found.topics).toEqual(expected.topics);
    expect(found.sources).toEqual(expected.sources);
    expect(found.heads).toEqual(expected.heads);
    // Nobody is told of a link to a document that is gone by now: its title isn't known any more.
    const told = (rows: typeof found.operations) =>
      rows.map(({ summary: _, ...row }) => row);
    expect(told(found.operations)).toEqual(told(expected.operations));
  });

  it("costs no document and no operation when nothing was missed", async () => {
    await indexer(db).onOperations(vault());
    reactor.resetReads();
    await indexer(db).recovery!.run();
    expect(reactor.reads).toMatchObject({ documents: 0, operations: 0 });
    expect(reactor.reads.headers).toBe(2); // the drive's, and one page for all it holds
  });

  it("is not hidden by a change that comes before the catch-up", async () => {
    const processor = indexer(db);
    await processor.onOperations(vault());
    reactor.change("a", { title: "missed" });
    await processor.onOperations([reactor.change("a", { title: "heard" })]);
    await processor.recovery!.run();
    const history = await db
      .selectFrom("graph_operations")
      .select("index")
      .where("document_id", "=", "a")
      .where("scope", "=", "global")
      .orderBy("index")
      .execute();
    expect(history.map((row) => row.index)).toEqual([0, 1, 2]);
  });

  it("reads every document of an index older than the heads once, whatever its rows say", async () => {
    await indexer(db).onOperations(vault());
    // Left by a replay that a later update broke off: an old state, and a link that is long gone.
    await db
      .updateTable("graph_nodes")
      .set({ title: "years ago" })
      .where("document_id", "=", "a")
      .execute();
    await db
      .updateTable("graph_edges")
      .set({ id: "a-b-CONTRADICTS", link_type: "CONTRADICTS" })
      .execute();
    await db.deleteFrom("graph_heads").execute();
    await up(db as unknown as IRelationalDb<DB>);
    reactor.resetReads();

    await indexer(db).recovery!.run();
    const { nodes, edges } = await shown(db);
    expect(nodes.map((node) => node.title)).toEqual(["A", "B"]);
    expect(edges.map((edge) => edge.id)).toEqual(["a-b-BUILDS_ON"]);
    expect(reactor.reads).toMatchObject({ documents: 3, operations: 0 });

    reactor.resetReads();
    await indexer(db).recovery!.run();
    expect(reactor.reads.documents).toBe(0);
  });

  it("gives a link the title its target has now", async () => {
    const processor = indexer(db);
    await processor.onOperations(vault());
    await processor.onOperations([
      reactor.change("b", { title: "B, renamed" }),
    ]);
    await processor.recovery!.run();
    expect((await shown(db)).edges[0].target_title).toBe("B, renamed");
  });

  it("comes after a delivery that failed, and the host isn't told of a failure", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const processor = indexer(db);
    await processor.onOperations(vault());
    const retry = vi
      .spyOn(processor.recovery!, "retry")
      .mockImplementation(() => {});
    vi.spyOn(
      processor as unknown as { applyAddRelationship: () => Promise<null> },
      "applyAddRelationship",
    ).mockRejectedValueOnce(new Error("database gone"));
    await processor.onOperations([reactor.link("b", "a", "RELATES_TO")]);
    expect((await shown(db)).edges).toHaveLength(1);
    expect(retry).toHaveBeenCalledTimes(1);
    await processor.recovery!.run();
    expect((await shown(db)).edges).toHaveLength(2);
    warn.mockRestore();
  });
});

describe("a drive's own deletion", () => {
  it("that fails is told to the host, which brings it again", async () => {
    const processor = new GraphIndexerProcessor(
      GraphIndexerProcessor.getNamespace(VAULT),
      { documentType: [], scope: [], branch: [], documentId: [] },
      db as unknown as IRelationalDb<DB>,
      VAULT,
      { embed: false, source: reactor.source },
    );
    await processor.onOperations(vault());
    const drop = vi
      .spyOn(
        processor as unknown as { dropNamespace: () => Promise<void> },
        "dropNamespace",
      )
      .mockRejectedValueOnce(new Error("database gone"))
      .mockResolvedValueOnce();
    const deleted = reactor.delete(VAULT);
    await expect(processor.onOperations([deleted])).rejects.toThrow(
      "database gone",
    );
    await processor.onOperations([deleted]);
    expect(drop).toHaveBeenCalledTimes(2);
  });
});

describe("a delivery without states", () => {
  it("has the state read from the document", async () => {
    const processor = indexer(db);
    await processor.onOperations(vault());
    const change = reactor.change("a", { title: "A3" });
    await processor.onOperations([
      { ...change, context: { ...change.context, resultingState: undefined } },
    ]);
    const { nodes } = await shown(db);
    expect(nodes[0]).toMatchObject({
      title: "A3",
      updated_at: change.operation.timestampUtcMs,
    });
  });
});

describe("whose documents", () => {
  it("are the drive's is not for its list of files to say", async () => {
    const processor = indexer(db);
    await processor.onOperations(vault());
    reactor.drive(OTHER);
    const secret = [
      ...reactor.create(OTHER, "secret"),
      reactor.change("secret", { title: "Secret" }),
    ];
    // Somebody who writes to the vault lists the other vault's note in it.
    reactor.documents.get(VAULT)!.global = {
      nodes: [
        { id: "secret", kind: "file", documentType: "bai/knowledge-note" },
      ],
    };
    const listed = reactor.change(VAULT, {}, "ADD_FILE");
    listed.operation.action.input = {
      id: "secret",
      documentType: "bai/knowledge-note",
    };
    await processor.onOperations([listed, ...secret]);
    await processor.recovery!.run();
    expect((await shown(db)).nodes.map((node) => node.id)).toEqual(["a", "b"]);
  });

  it("another drive holds leave the index at the next start", async () => {
    reactor.drive(OTHER);
    reactor.create(OTHER, "secret");
    reactor.change("secret", { title: "Secret" });
    await indexer(db).onOperations(vault());
    await db
      .insertInto("graph_nodes")
      .values({
        id: "secret",
        document_id: "secret",
        title: "Secret",
        description: null,
        note_type: null,
        status: null,
        updated_at: "2026",
      })
      .execute();
    await indexer(db).recovery!.run();
    expect((await shown(db)).nodes.map((node) => node.id)).toEqual(["a", "b"]);
  });

  it("come and go with the drive's own edges", async () => {
    const processor = indexer(db);
    await processor.onOperations(vault());
    reactor.create(null, "made-before");
    reactor.change("made-before", { title: "Made before" });
    await processor.onOperations([reactor.link(VAULT, "made-before", "child")]);
    expect((await shown(db)).nodes.map((node) => node.title)).toEqual([
      "A",
      "B",
      "Made before",
    ]);
    await processor.onOperations([
      reactor.unlink(VAULT, "made-before", "child"),
    ]);
    expect((await shown(db)).nodes.map((node) => node.title)).toEqual([
      "A",
      "B",
    ]);
  });
});

describe("a document that left while nobody listened", () => {
  const titles = async () =>
    (await shown(db)).nodes.map((node) => node.title);

  it("is gone though the drive's edge to it was left behind", async () => {
    await indexer(db).onOperations(vault());
    reactor.documents.delete("b");
    await indexer(db).recovery!.run();
    expect(await titles()).toEqual(["A"]);
  });

  it("doesn't come back when only its place in the tree was taken away", async () => {
    const processor = indexer(db);
    await processor.onOperations(vault());
    reactor.documents.get(VAULT)!.global = {
      nodes: [{ id: "a" }, { id: "s" }],
    };
    const removed = reactor.change(VAULT, {}, "DELETE_NODE");
    removed.operation.action.input = { id: "b" };
    await processor.onOperations([removed]);
    expect(await titles()).toEqual(["A"]);
    await indexer(db).recovery!.run();
    expect(await titles()).toEqual(["A"]);
    // An earlier version that removed it knows nothing of the heads.
    await db
      .insertInto("graph_heads")
      .values({
        document_id: "b",
        global_head: 1,
        document_head: 1,
        projection: 1,
        state_at: "2026",
      })
      .execute();
    await indexer(db).recovery!.run();
    expect(await titles()).toEqual(["A"]);
  });

  it("has its whole history again when it is back, though an earlier version removed it and left its head", async () => {
    await indexer(db).onOperations(vault());
    const before = await shown(db);
    for (const table of ["graph_nodes", "graph_operations"] as const)
      await db.deleteFrom(table).where("document_id", "=", "b").execute();
    await indexer(db).recovery!.run();
    const after = await shown(db);
    expect(after.nodes).toEqual(before.nodes);
    expect(after.operations).toEqual(before.operations);
  });

  it("is gone though it was only taken out of the drive, not deleted", async () => {
    await indexer(db).onOperations(vault());
    reactor.unlink(VAULT, "b", "child");
    await indexer(db).recovery!.run();
    expect(await titles()).toEqual(["A"]);
  });
});

describe("a note that is only in the drive's list", () => {
  it("keeps the rows an earlier version made, the log says so, and the drive's edge brings it up to date", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await indexer(db).onOperations(vault());
    reactor.create(null, "listed");
    reactor.change("listed", { title: "New" });
    await db
      .insertInto("graph_nodes")
      .values({
        id: "listed",
        document_id: "listed",
        title: "Old",
        description: null,
        note_type: null,
        status: null,
        updated_at: "2026",
      })
      .execute();
    const processor = indexer(db);
    await processor.recovery!.run();
    const titles = async () =>
      (await shown(db)).nodes.map((node) => node.title);
    expect(await titles()).toEqual(["A", "B", "Old"]);
    expect(warn.mock.calls.flat().join()).toMatch(
      /1 document\(s\) of drive vault lack the drive's "child" relationship/,
    );
    await processor.onOperations([reactor.link(VAULT, "listed", "child")]);
    expect(await titles()).toEqual(["A", "B", "New"]);
    warn.mockRestore();
  });
});

describe("a note made in another drive", () => {
  it("brings its history and links, though it is changed in the delivery that moves it", async () => {
    const processor = indexer(db);
    await processor.onOperations(vault());
    reactor.drive(OTHER);
    reactor.create(OTHER, "moved");
    reactor.change("moved", { title: "Moved" });
    reactor.link("moved", "a", "BUILDS_ON");
    await processor.onOperations([
      reactor.unlink(OTHER, "moved", "child"),
      reactor.link(VAULT, "moved", "child"),
      reactor.change("moved", { title: "Moved here" }),
    ]);
    const { nodes, edges, operations } = await shown(db);
    expect(nodes.map((node) => node.title)).toEqual(["A", "B", "Moved here"]);
    expect(edges.map((edge) => edge.source_document_id)).toContain("moved");
    expect(
      operations.filter((row) => row.document_id === "moved"),
    ).toHaveLength(4);
  });
});

describe("vectors", () => {
  const settled = () => new Promise((resolve) => setTimeout(resolve, 100));

  it("are made once for a text, whatever else happens", async () => {
    const processor = indexer(db, { embed: true });
    await processor.onOperations(vault());
    await settled();
    expect(generateEmbedding).toHaveBeenCalledTimes(2);

    await processor.onOperations([
      reactor.change("a", { status: "CANONICAL" }, "SET_STATUS"),
    ]);
    // The index of an earlier version: every document is read again.
    await db.updateTable("graph_heads").set({ projection: null }).execute();
    await indexer(db, { embed: true }).recovery!.run();
    // An admin's rerun.
    await processor.clear();
    await settled();
    expect(generateEmbedding).toHaveBeenCalledTimes(2);
    expect((await shown(db)).nodes.map((node) => node.title)).toEqual([
      "A",
      "B",
    ]);
  });

  it("are made at the next start for an edit that was taken in but not embedded", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const processor = indexer(db, { embed: true });
    await processor.onOperations(vault());
    await settled();
    generateEmbedding.mockRejectedValueOnce(new Error("stopped"));
    await processor.onOperations([reactor.change("b", { title: "B2" })]);
    await settled();
    generateEmbedding.mockClear();

    const next = indexer(db, { embed: true });
    await next.initAndUpgrade();
    await next.recovery!.run();
    await settled();
    expect(generateEmbedding.mock.calls).toEqual([["B2"]]);
    warn.mockRestore();
  });

  it("go with their note", async () => {
    await indexer(db, { embed: true }).onOperations(vault());
    await settled();
    reactor.delete("b");
    await indexer(db, { embed: true }).recovery!.run();
    expect(
      (
        await db.selectFrom("note_embeddings").select("document_id").execute()
      ).map((row) => row.document_id),
    ).toEqual(["a"]);
  });
});

describe("where the index starts", () => {
  const start = async (read: unknown) => {
    const module = {
      processorApp: "switchboard",
      relationalDb: { createNamespace: () => Promise.resolve(db) },
      read,
    } as unknown as Parameters<typeof graphIndexerFactoryBuilder>[0];
    const header = { id: VAULT, meta: { preferredEditor: "knowledge-vault" } };
    const [record] = await graphIndexerFactoryBuilder(module)(header as never);
    await (record.processor as GraphIndexerProcessor).onDisconnect();
    return record;
  };

  it("is the present where it can read the documents, and the beginning elsewhere", async () => {
    vault();
    expect(await start(reactor.client)).toMatchObject({
      startFrom: "current",
      replayState: "operations",
    });
    const { documentIndexer: _, ...remote } = reactor.client;
    expect(await start(remote)).toMatchObject({ startFrom: "beginning" });
  });
});
