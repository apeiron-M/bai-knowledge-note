/**
 * `changes()` on windows the size a vault reaches: how long the query takes.
 * These tests build thousands of rows, so they run apart from the behaviour
 * tests in graph-changes.test.ts and in parallel with them.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../helpers/create-test-db.js";
import { createGraphQuery } from "../../processors/graph-indexer/query.js";
import type { OperationRow } from "../../processors/graph-indexer/changes.js";
import { insertOps, type TestDb } from "./graph-changes.helpers.js";

describe("graph query: changes() at scale", () => {
  let harness: TestDb;
  beforeEach(async () => {
    harness = await createTestDb();
  });
  afterEach(async () => {
    await harness.cleanup();
  });

  it("answers a window of 1,000 notes created and re-saved later without reading their bodies, in seconds", async () => {
    const db = harness.db;
    const body = (n: number, v: number) => `claim ${n} v${v}\n${"body line of a long note\n".repeat(1200)}`;
    const rows: OperationRow[] = [];
    const at = (base: string, s: number) => new Date(Date.parse(base) + s * 1000).toISOString();
    for (let n = 0; n < 1000; n++) {
      const doc = `n${n}`;
      const note = (operationType: string, input: unknown, timestamp: string, index: number): OperationRow => ({ documentId: doc, documentType: "bai/knowledge-note", operationType, timestamp, index, inputJson: JSON.stringify(input), signerAddress: null });
      rows.push(
        note("CREATE_DOCUMENT", {}, at("2026-09-02T10:00:00.000Z", n), 0),
        note("SET_TITLE", { title: `Claim ${n}` }, at("2026-09-02T10:00:01.000Z", n), 1),
        note("SET_CONTENT", { content: body(n, 1) }, at("2026-09-02T10:00:02.000Z", n), 2),
        note("SET_TITLE", { title: `Claim ${n}` }, at("2026-11-03T10:00:00.000Z", n), 3),
        note("SET_CONTENT", { content: body(n, 2) }, at("2026-11-03T10:00:01.000Z", n), 4),
      );
    }
    await insertOps(db, rows);
    const started = performance.now();
    const d = await createGraphQuery(db).changes({ since: "2026-09-01T00:00:00.000Z", until: "2026-11-04T00:00:00.000Z" }, {}, {});
    const elapsed = performance.now() - started;
    expect(d.totals.created).toBe(1000);
    // Measured ~0.3 s here (bodies of 30 KB each, 2,000 of them, before and after the fix alike on PGlite).
    expect(elapsed).toBeLessThan(1500);
  }, 120_000);

  it("answers a window of 20,000 operations in under two seconds", async () => {
    const db = harness.db;
    const rows: OperationRow[] = [];
    const types = ["ADD_RELATIONSHIP", "SET_METADATA_FIELD", "ADD_TOPIC", "APPROVE_NOTE", "SET_CONTENT"];
    for (let i = 0; i < 20_000; i++) {
      const doc = `n${i % 1000}`;
      const type = types[Math.floor(i / 1000) % types.length];
      const input =
        type === "SET_CONTENT"
          ? { content: `claim ${i}\n${"body line\n".repeat(20)}` }
          : type === "SET_METADATA_FIELD"
            ? { field: i % 2 ? "version" : "filePath", value: `v${i}` }
            : type === "ADD_RELATIONSHIP"
              ? { sourceId: doc, targetId: `n${(i + 1) % 1000}`, relationshipType: "RELATES_TO", metadata: { reason: "x".repeat(200) } }
              : { name: "t" };
      rows.push({
        documentId: doc,
        documentType: "bai/knowledge-note",
        operationType: type,
        timestamp: new Date(Date.parse("2026-11-03T00:00:00.000Z") + i * 1000).toISOString(),
        index: i,
        inputJson: JSON.stringify(input),
        signerAddress: "0xabc",
      });
    }
    await insertOps(db, rows);
    const started = performance.now();
    const d = await createGraphQuery(db).changes({ since: "2026-11-03T00:00:00.000Z", until: "2026-11-04T00:00:00.000Z" }, {}, {});
    const elapsed = performance.now() - started;
    expect(d.totals.operations).toBe(20_000);
    expect(d.totals.documents).toBe(1000);
    expect(elapsed).toBeLessThan(2000);
  }, 60_000);
});
