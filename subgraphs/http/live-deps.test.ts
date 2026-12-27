import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import type { BaseSubgraph } from "@powerhousedao/reactor-api";
import { Kysely } from "kysely";
import { PGlite } from "@electric-sql/pglite";
import { PGliteDialect } from "kysely-pglite-dialect";
import type { IRelationalDb } from "@powerhousedao/shared/processors";
import { up } from "../../processors/graph-indexer/migrations.js";
import type { DB } from "../../processors/graph-indexer/schema.js";
import { upsertEmbedding } from "../../processors/graph-indexer/embedding-store.js";
import { clearDbHandleCache } from "../knowledge-graph/helpers/db.js";
import { buildStructureRouteDeps } from "./live-deps.js";
import { spyStatements } from "../../tests/helpers/spy-statements.js";

describe("buildStructureRouteDeps().similar", () => {
  let pglite: PGlite;
  let db: Kysely<DB>;
  const executedSql: string[] = [];

  beforeAll(async () => {
    pglite = new PGlite();
    const spy = spyStatements(pglite, executedSql);
    db = new Kysely<DB>({ dialect: new PGliteDialect(spy) });
    await up(db as unknown as IRelationalDb<DB>);
  });

  afterAll(async () => {
    clearDbHandleCache();
    await db.destroy();
  });

  beforeEach(() => {
    clearDbHandleCache();
  });

  it("loads similar candidate nodes in one batched query rather than N+1", async () => {
    const vec = (x: number, y: number) => [x, y, 0, 0];
    await db
      .insertInto("graph_nodes")
      .values([
        {
          id: "self",
          document_id: "self",
          title: "Self",
          description: null,
          note_type: null,
          status: "CANONICAL",
          updated_at: "2026-01-01T00:00:00Z",
        },
        {
          id: "n1",
          document_id: "n1",
          title: "Closest",
          description: null,
          note_type: null,
          status: "CANONICAL",
          updated_at: "2026-01-01T00:00:00Z",
        },
        {
          id: "arch",
          document_id: "arch",
          title: "Archived",
          description: null,
          note_type: null,
          status: "ARCHIVED",
          updated_at: "2026-01-01T00:00:00Z",
        },
        {
          id: "n2",
          document_id: "n2",
          title: "Second",
          description: null,
          note_type: null,
          status: "CANONICAL",
          updated_at: "2026-01-01T00:00:00Z",
        },
        {
          id: "n3",
          document_id: "n3",
          title: "Third",
          description: null,
          note_type: null,
          status: "CANONICAL",
          updated_at: "2026-01-01T00:00:00Z",
        },
      ])
      .execute();

    await upsertEmbedding(db, "self", vec(1, 0), "h0");
    await upsertEmbedding(db, "n1", vec(0.99, 0.14), "h1");
    await upsertEmbedding(db, "arch", vec(0.95, 0.31), "ha");
    await upsertEmbedding(db, "n2", vec(0.8, 0.6), "h2");
    await upsertEmbedding(db, "n3", vec(0.5, 0.86), "h3");

    const subgraph = {
      relationalDb: { queryNamespace: () => db },
      reactorClient: {},
      resolveCanonicalDocumentId: vi.fn(),
      authorizationService: {},
    } as unknown as BaseSubgraph;

    const deps = buildStructureRouteDeps(subgraph);
    executedSql.length = 0;
    const hits = await deps.similar("drive-1", "self", 2);

    expect(
      hits.map((h) => (h as { node: { documentId: string } }).node.documentId),
    ).toEqual(["n1", "n2"]);
    // 1 batched SELECT from graph_nodes instead of 4 per-candidate queries.
    const nodeSelects = executedSql.filter((s) =>
      /from "graph_nodes"/i.test(s),
    );
    expect(nodeSelects).toHaveLength(1);
  });
});
