import { expect, it, vi } from "vitest";
import { mountHook, update } from "./test/mount-hook.js";
import { fetchDocumentOperations, type DocumentOperation } from "./document-revisions.js";
import { useRevisionHistory, type RevisionModel } from "./use-revision-history.js";
import { useDocumentRevisions } from "./use-document-revisions.js";
import { useSignatureVerification } from "./use-signature-verification.js";
import { verifySignatureTuple, type VerificationResult } from "./verify-signature.js";

vi.mock("./verify-signature.js", () => ({ verifySignatureTuple: vi.fn() }));

vi.mock("./vault-live.js", () => ({ debounced: (fn: () => void) => fn, onVaultRemoteChange: () => () => {} }));
vi.mock("./subgraph-endpoint.js", () => ({ resolveReactorEndpoint: () => "local" }));
vi.mock(import("./document-revisions.js"), async (original) => ({
  ...await original(),
  fetchDocumentOperations: vi.fn(),
}));

function op(index: number): DocumentOperation {
  const timestampUtcMs = "2026-12-01T00:00:00.000Z";
  return {
    index, skip: 0, timestampUtcMs, hash: String(index), error: null,
    action: { id: String(index), type: "EDIT", scope: "global", timestampUtcMs, input: {}, context: null },
  };
}

it("keeps history on refresh, clears it on a switch and drops stale answers", async () => {
  const fetch = vi.mocked(fetchDocumentOperations);
  const first = [op(0)];
  fetch.mockResolvedValue(first);
  const view = await mountHook((id: string) => useDocumentRevisions(id, 1), "one");
  expect(view.commits[0].isLoading).toBe(true);
  const old = Promise.withResolvers<DocumentOperation[]>();
  fetch.mockReturnValueOnce(old.promise);
  await update(view.current().refetch);
  expect(view.current().operations).toBe(first);
  expect(view.current().isLoading).toBe(true);
  const next = Promise.withResolvers<DocumentOperation[]>();
  fetch.mockReturnValueOnce(next.promise);
  await view.render("two");
  expect(view.current().operations).toEqual([]);
  await update(() => old.resolve(first));
  expect(view.current().isLoading).toBe(true);
  await update(() => next.reject(new Error("offline")));
  expect(view.current().error).toBe("We couldn't load the history. Please try again.");
  expect(view.current().operations).toEqual([]);
});

it("reuses replayed snapshots across slider moves, then follows the head after undo", async () => {
  const model: RevisionModel<{ index: number }> = {
    subject: "note", bodyLabel: "body",
    replay: (_, index) => ({ snapshot: { index }, failures: [] }),
    snapshotText: () => ({ title: "", body: "", description: "" }),
    describeOperation: () => "", operationKind: () => "content", renderSnapshot: () => null,
  };
  vi.mocked(fetchDocumentOperations).mockResolvedValue([op(0), op(1), op(2)]);
  const view = await mountHook((version: number) => useRevisionHistory("doc", version, undefined, model), 3);
  const head = view.current().snapshot;
  expect(head?.index).toBe(2);
  expect(view.current().verdictFor(view.current().operations[0])).toEqual({ status: "unsigned" });
  await update(() => view.current().selectPos(1));
  await update(view.current().jumpToCurrent);
  expect(view.current().snapshot).toBe(head);
  await update(() => view.current().selectPos(1));
  vi.mocked(fetchDocumentOperations).mockResolvedValue([op(0)]);
  await view.render(4);
  expect(view.current().atHead).toBe(true);
  expect(view.current().snapshot?.index).toBe(0);
});

it("keeps a late verdict off a reused row id and serves it immediately when the signature returns", async () => {
  const pending = Promise.withResolvers<VerificationResult>();
  vi.mocked(verifySignatureTuple).mockReturnValue(pending.promise);
  const view = await mountHook((items: { id: string; signature: string | null }[]) =>
    useSignatureVerification(items), [{ id: "1", signature: "first" }]);
  expect(view.current().has("1")).toBe(false);
  await view.render([{ id: "1", signature: null }]);
  const result = { status: "invalid" as const, reason: "test" };
  await update(() => pending.resolve(result));
  expect(view.current().get("1")).toEqual({ status: "unsigned" });
  const before = view.commits.length;
  await view.render([{ id: "2", signature: "first" }]);
  expect(view.commits[before].get("2")).toBe(result);
  expect(verifySignatureTuple).toHaveBeenCalledTimes(1);
});
