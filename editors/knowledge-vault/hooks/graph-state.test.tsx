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

it("asks for each link without its id and its target's title, and fills both in", async () => {
  drive.id = "links";
  const [a, b, source] = ["a", "b", "c"].map((c) => `${c.repeat(8)}-0000-4000-8000-${c.repeat(12)}`);
  const titles: Record<string, string> = { [a]: "First", [b]: "A note with a title of a usual length, about sixty letters" };
  const link = (from: string, to: string, linkType: string, reason: string | null) => ({
    id: `${from}-${to}-${linkType}`, sourceDocumentId: from, targetDocumentId: to, linkType,
    targetTitle: titles[to] ?? null, reason, confidence: reason && "grounded",
  });
  // As the server has them: a link keeps the title from when it was made.
  const stored = [link(b, a, "BUILDS_ON", "why"), link(a, source, "DERIVED_FROM", null), link(a, b, "RELATES_TO", null)];
  const shown = () => stored.map((e) => ({ ...e, targetTitle: titles[e.targetDocumentId] ?? null }));
  const kept = [link(a, b, "CONTRADICTS", "kept")];
  sessionStorage.setItem("bai-graph-snapshot:v1:links", JSON.stringify({ nodes: [{ documentId: a }], edges: kept, allNodes: [] }));

  const sent: number[] = [];
  vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ data: {} })));
  // Answers with the fields that were asked for, as GraphQL does.
  vi.mocked(fetchKnowledgeGraph).mockImplementation((_url, init) => {
    const { query } = JSON.parse(init?.body as string) as { query: string };
    const asked = /knowledgeGraphEdges\([^)]*\) \{([^}]*)\}/.exec(query)![1].trim().split(/\s+/);
    const edges = stored.map((e) => Object.fromEntries(Object.entries(e).filter(([field]) => asked.includes(field))));
    sent.push(JSON.stringify(edges).length);
    return Promise.resolve(Response.json({ data: {
      knowledgeGraphNodes: Object.entries(titles).map(([documentId, title]) => ({ documentId, title })),
      knowledgeGraphEdges: edges,
    } }));
  });
  const settle = () => update(() => new Promise((resolve) => setTimeout(resolve, 20)));

  const view = await mountHook(() => useGraphMetadata(), null);
  expect(view.commits[0].edges).toEqual(kept);
  await settle();
  expect(view.current().edges).toEqual(shown());

  titles[b] = "Renamed";
  await update(() => view.current().refetch());
  await settle();
  expect(view.current().edges).toEqual(shown());
  expect(view.current().edges[2].targetTitle).toBe("Renamed");

  // Before: 924 characters for these three links, in each of the two answers.
  expect(sent).toEqual([531, 531]);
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
