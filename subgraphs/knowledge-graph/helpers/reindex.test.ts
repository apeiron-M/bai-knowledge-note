import { afterEach, describe, expect, it } from "vitest";
import { createTestDb } from "../../../tests/helpers/create-test-db.js";
import { FakeReactor } from "../../../tests/processor/fake-reactor.js";
import type { GraphSubgraph } from "./db.js";
import { reindexDrive } from "./reindex.js";

let cleanup = async () => {};
afterEach(() => cleanup());

describe("a reindex", () => {
  it("reads no document that the drive's list names and another drive holds", async () => {
    const harness = await createTestDb();
    cleanup = harness.cleanup;
    const reactor = new FakeReactor();
    for (const drive of ["vault", "other-vault"]) reactor.drive(drive);
    reactor.create("vault", "ours");
    reactor.change("ours", { title: "Ours" });
    reactor.create("other-vault", "secret");
    reactor.change("secret", { title: "Secret" });
    const nodes = ["ours", "secret"].map((id) => ({
      id,
      kind: "file",
      documentType: "bai/knowledge-note",
    }));
    reactor.documents.get("vault")!.global = { nodes };

    const subgraph = {
      relationalDb: { createNamespace: () => Promise.resolve(harness.db) },
      readClient: reactor.client,
    };
    const { indexedNodes, errors } = await reindexDrive(
      subgraph as unknown as GraphSubgraph,
      "vault",
    );
    expect(errors).toEqual([]);
    expect(indexedNodes).toBe(1);
    const rows = await harness.db
      .selectFrom("graph_nodes")
      .select("title")
      .execute();
    expect(rows).toEqual([{ title: "Ours" }]);
  });
});
