import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchKnowledgeGraph,
  resetKnowledgeGraphRoutes,
} from "./knowledge-graph-route.js";

const CURRENT = "https://switchboard.example/graphql/knowledge-graph";
const LEGACY = "https://switchboard.example/graphql/knowledgeGraph";
const init = { method: "POST", body: "{}" };

/** A fetch that answers 200 on the routes in `served` and 404 everywhere else. */
function serving(...served: string[]) {
  const calls: string[] = [];
  const fetchStub = vi.fn((url: string) => {
    calls.push(url);
    return Promise.resolve(
      new Response(served.includes(url) ? "ok" : "Cannot POST", {
        status: served.includes(url) ? 200 : 404,
      }),
    );
  });
  vi.stubGlobal("fetch", fetchStub);
  return calls;
}

describe("fetchKnowledgeGraph", () => {
  beforeEach(() => resetKnowledgeGraphRoutes());
  afterEach(() => vi.unstubAllGlobals());

  it("asks the current route once when the Switchboard serves it", async () => {
    const calls = serving(CURRENT);
    const response = await fetchKnowledgeGraph(CURRENT, init);
    expect(response.status).toBe(200);
    expect(calls).toEqual([CURRENT]);
  });

  it("falls back to the legacy route on a 404, then goes there directly", async () => {
    const calls = serving(LEGACY);
    expect((await fetchKnowledgeGraph(CURRENT, init)).status).toBe(200);
    expect(calls).toEqual([CURRENT, LEGACY]);
    expect((await fetchKnowledgeGraph(CURRENT, init)).status).toBe(200);
    expect(calls).toEqual([CURRENT, LEGACY, LEGACY]);
  });

  it("finds the current route again once the Switchboard is upgraded", async () => {
    let calls = serving(LEGACY);
    await fetchKnowledgeGraph(CURRENT, init);
    calls = serving(CURRENT);
    expect((await fetchKnowledgeGraph(CURRENT, init)).status).toBe(200);
    expect(calls).toEqual([LEGACY, CURRENT]);
    await fetchKnowledgeGraph(CURRENT, init);
    expect(calls).toEqual([LEGACY, CURRENT, CURRENT]);
  });

  it("returns the first answer when neither route exists", async () => {
    const calls = serving();
    const response = await fetchKnowledgeGraph(CURRENT, init);
    expect(response.status).toBe(404);
    expect(calls).toEqual([CURRENT, LEGACY]);
    // Nothing was learnt: the next request starts on the current route again.
    await fetchKnowledgeGraph(CURRENT, init);
    expect(calls.at(-2)).toBe(CURRENT);
  });

  it("does not retry an answer that is not a 404", async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        calls.push(url);
        return Promise.resolve(new Response("no", { status: 401 }));
      }),
    );
    expect((await fetchKnowledgeGraph(CURRENT, init)).status).toBe(401);
    expect(calls).toEqual([CURRENT]);
  });

  it("keeps the query string and remembers per endpoint", async () => {
    const calls = serving(`${LEGACY}?x=1`);
    await fetchKnowledgeGraph(`${CURRENT}?x=1`, init);
    expect(calls).toEqual([`${CURRENT}?x=1`, `${LEGACY}?x=1`]);
    const other = "https://other.example/graphql/knowledge-graph";
    await fetchKnowledgeGraph(other, init);
    expect(calls.at(-2)).toBe(other);
  });

  it("passes every other URL straight to fetch", async () => {
    const reactor = "https://switchboard.example/graphql";
    const lookalike = "https://switchboard.example/graphql/knowledge-graph-extra";
    const calls = serving();
    expect((await fetchKnowledgeGraph(reactor, init)).status).toBe(404);
    expect((await fetchKnowledgeGraph(lookalike, init)).status).toBe(404);
    expect(calls).toEqual([reactor, lookalike]);
  });
});
