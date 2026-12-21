import { afterEach, expect, it, vi } from "vitest";
import { mountHook, update } from "../../shared/test/mount-hook.js";
import { fetchKnowledgeGraph } from "../../shared/knowledge-graph-route.js";
import { useGraphMetadata } from "./use-graph-metadata.js";
import { saveSearchQuery, useGraphSearch } from "./use-graph-search.js";

const drive = vi.hoisted(() => ({ id: "graph" }));
vi.mock("@powerhousedao/reactor-browser", () => ({
  useSelectedDriveId: () => drive.id,
  useFileNodesInSelectedDrive: () => [],
}));
vi.mock("../../shared/authed-fetch.js", () => ({ authHeaders: () => ({}) }));
vi.mock("../../shared/knowledge-graph-route.js", () => ({ fetchKnowledgeGraph: vi.fn() }));
vi.mock("./subgraph-endpoint.js", () => ({
  resolveKnowledgeGraphEndpoint: () => "graph",
  resolveReactorEndpoint: () => "tree",
}));

afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
  vi.resetAllMocks();
});

it("paints the drive snapshot, retains a failed leg, and clears both on a cold switch", async () => {
  sessionStorage.setItem("bai-graph-snapshot:v1:graph", JSON.stringify({
    nodes: [{ documentId: "cached" }], allNodes: [{ id: "folder", kind: "folder" }],
  }));
  const first = Promise.withResolvers<Response>();
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(null, { status: 503 })));
  vi.mocked(fetchKnowledgeGraph).mockReturnValue(first.promise);
  const view = await mountHook(() => useGraphMetadata(), null);
  expect(view.commits[0].nodes[0].documentId).toBe("cached");
  expect(view.current().isLoading).toBe(true);
  await update(() => first.resolve(Response.json({ data: { knowledgeGraphNodes: [{ documentId: "live" }] } })));
  expect(view.current().nodes[0].documentId).toBe("live");
  expect(view.current().allNodes[0].id).toBe("folder");
  expect(view.current().isLoading).toBe(false);
  expect(view.current().error?.message).toContain("503");
  vi.mocked(fetchKnowledgeGraph).mockReturnValue(new Promise(() => {}));
  drive.id = "cold";
  await view.render(null);
  expect(view.current()).toMatchObject({ nodes: [], allNodes: [], isLoading: true, error: null });
});

it("debounces restored search, ignores late hits and empties the list on clear", async () => {
  vi.useFakeTimers();
  saveSearchQuery("one");
  const fetch = vi.mocked(fetchKnowledgeGraph);
  fetch.mockImplementation(() => Promise.resolve(Response.json({ data: { knowledgeGraphTopics: [] } })));
  const view = await mountHook(() => useGraphSearch(), null);
  expect(view.commits[0].loading).toBe(true);
  const first = Promise.withResolvers<Response>();
  const hits = (documentId: string) => Response.json({
    data: { knowledgeGraphSemanticSearch: [{ node: { documentId } }] },
  });
  fetch.mockClear().mockReturnValueOnce(first.promise).mockResolvedValueOnce(hits("two"));
  await update(() => vi.advanceTimersByTimeAsync(299).then(() => {}));
  expect(fetch).not.toHaveBeenCalled();
  await update(() => vi.advanceTimersByTimeAsync(1).then(() => {}));
  await update(() => view.current().setQuery("two"));
  await update(() => vi.advanceTimersByTimeAsync(300).then(() => {}));
  expect(view.current().results[0].documentId).toBe("two");
  await update(() => first.resolve(hits("one")));
  expect(view.current().results[0].documentId).toBe("two");
  await update(() => view.current().setQuery("   "));
  expect(view.current()).toMatchObject({ loading: false, results: [] });
});
