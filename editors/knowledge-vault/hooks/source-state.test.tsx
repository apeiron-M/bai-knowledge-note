import { expect, it, vi } from "vitest";
import { mountHook, update } from "../../shared/test/mount-hook.js";
import { useSourceRows } from "./use-source-rows.js";
import { useSourceTimeline } from "./use-source-timeline.js";
import { useSaveOptions } from "./use-save-answer.js";

const mocks = vi.hoisted(() => ({ rows: vi.fn(), timeline: vi.fn(), maps: vi.fn(), docs: [], complete: true }));
vi.mock("../lib/source-rows-client.js", () => ({ fetchSourceRows: mocks.rows }));
vi.mock(import("../lib/timeline/source-timeline-client.js"), async (original) => ({
  ...await original(),
  fetchSourceTimeline: mocks.timeline,
}));
vi.mock("./use-reactor-docs.js", () => ({ useReactorDocsWithRefetch: () => mocks }));
vi.mock("./reactor-doc-cache.js", () => ({ subscribeDocMutations: () => () => {} }));
vi.mock("../lib/chat/vault-tools-browser.js", () => ({
  executeTool: mocks.maps, noteTopics: () => Promise.resolve(new Map()),
}));

it("keeps warm rows during refresh and isolates unsupported drives", async () => {
  const rows = [{ id: "row" }];
  mocks.rows.mockResolvedValue({ kind: "rows", rows });
  const view = await mountHook((drive: string) => useSourceRows(drive), "modern");
  expect(view.current().rows).toBe(rows);
  const stale = Promise.withResolvers<unknown>();
  mocks.rows.mockReturnValueOnce(stale.promise).mockResolvedValue({ kind: "unsupported" });
  await update(view.current().refetch);
  expect(view.current().rows).toBe(rows);
  await view.render("legacy");
  await update(() => stale.resolve({ kind: "rows", rows: [] }));
  expect(view.current()).toMatchObject({ rows: null, unsupported: true });
});

it("holds the complete browser timeline while rebuilding and releases it on a server drive", async () => {
  mocks.timeline.mockResolvedValue({ kind: "unsupported" });
  const graph = { allNodes: [], edges: [], nodes: [], error: null, isLoading: false, refetch: vi.fn() };
  const view = await mountHook((id: string) => useSourceTimeline(id, graph), "old");
  const held = view.current().timeline;
  expect(view.current().mode).toBe("browser");
  expect(held).not.toBeNull();
  mocks.complete = false;
  await view.render("old");
  expect(view.current().timeline).toBe(held);
  mocks.timeline.mockResolvedValue({ kind: "timeline", timeline: { additions: [] } });
  await view.render("new");
  expect(view.current().mode).toBe("server");
  expect(view.current().timeline).not.toBe(held);
});

it("keeps map choices during reload but drops a late response from a closed form", async () => {
  const answer = (id: string) => ({ ok: true, data: { maps: [{ documentId: id }] } });
  mocks.maps.mockResolvedValue(answer("first"));
  const view = await mountHook((id: string) => useSaveOptions("drive", [id], !!id), "one");
  const stale = Promise.withResolvers<unknown>();
  mocks.maps.mockReturnValueOnce(stale.promise).mockResolvedValue(answer("last"));
  await view.render("two");
  expect(view.current()).toMatchObject({ loading: true, maps: [{ documentId: "first" }] });
  await view.render("");
  await view.render("three");
  await update(() => stale.resolve(answer("stale")));
  expect(view.current()).toMatchObject({ loading: false, maps: [{ documentId: "last" }] });
});
