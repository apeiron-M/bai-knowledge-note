import { authHeaders } from "../../shared/authed-fetch.js";
import { fetchKnowledgeGraph } from "../../shared/knowledge-graph-route.js";
import { useState, useEffect, useCallback, useMemo } from "react";
import { useSelectedDriveId } from "@powerhousedao/reactor-browser";
import { resolveKnowledgeGraphEndpoint } from "./subgraph-endpoint.js";

/* ------------------------------------------------------------------ */
/*  Types                                                             */
/* ------------------------------------------------------------------ */

export type SearchResult = {
  documentId: string;
  title: string | null;
  description: string | null;
  noteType: string | null;
  status: string | null;
  topics: string[];
  similarity?: number;
  matchedBy?: string[];
};

export type TopicInfo = {
  name: string;
  noteCount: number;
};

/* ------------------------------------------------------------------ */
/*  GraphQL helpers                                                   */
/* ------------------------------------------------------------------ */

const DEBOUNCE_MS = 300;

async function graphqlFetch<T>(
  endpoint: string,
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T | null> {
  try {
    const res = await fetchKnowledgeGraph(endpoint, {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ query, variables }),
      ...(signal ? { signal } : {}),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { data?: T; errors?: unknown[] };
    if (json.errors) {
      console.warn("[useGraphSearch] GraphQL errors:", json.errors);
    }
    return json.data ?? null;
  } catch (err) {
    if (!signal?.aborted) console.warn("[useGraphSearch] Fetch failed:", err);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/*  Queries                                                           */
/* ------------------------------------------------------------------ */

// The query is embedded SERVER-side — the browser never loads the model.
// This resolver degrades to keyword search internally when the server's
// embedder or the drive's embeddings are unavailable, so one call covers
// every deployment state.
const SEMANTIC_SEARCH_QUERY = `
  query SemanticSearch($driveId: ID!, $query: String!, $limit: Int) {
    knowledgeGraphSemanticSearch(driveId: $driveId, query: $query, mode: SEMANTIC, limit: $limit) {
      node { documentId title description noteType status topics }
      similarity
      matchedBy
    }
  }
`;

/**
 * One server search, ranked by meaning (the resolver falls back to keyword
 * itself): null when the request fails or the deployment predates the field.
 */
export async function fetchSemanticSearch(
  endpoint: string,
  driveId: string,
  query: string,
  limit: number,
  signal?: AbortSignal,
): Promise<SearchResult[] | null> {
  const data = await graphqlFetch<{
    knowledgeGraphSemanticSearch: Array<{
      node: Omit<SearchResult, "similarity" | "matchedBy">;
      similarity: number;
      matchedBy: string[];
    }>;
  }>(endpoint, SEMANTIC_SEARCH_QUERY, { driveId, query, limit }, signal);
  if (!data?.knowledgeGraphSemanticSearch) return null;
  // Already a 0..1 relevance for every mode — the server rescales its fused
  // rank score before returning it.
  return data.knowledgeGraphSemanticSearch.map((r) => ({ ...r.node, similarity: r.similarity, matchedBy: r.matchedBy }));
}

const KEYWORD_SEARCH_QUERY = `
  query FullSearch($driveId: ID!, $query: String!, $limit: Int) {
    knowledgeGraphFullSearch(driveId: $driveId, query: $query, limit: $limit) {
      documentId title description noteType status topics
    }
  }
`;

const TOPICS_QUERY = `
  query Topics($driveId: ID!) {
    knowledgeGraphTopics(driveId: $driveId) { name noteCount }
  }
`;

/* ------------------------------------------------------------------ */
/*  Hook                                                              */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = "bai-search-state";

function loadSearchState(): { query: string } {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { query?: string };
      return { query: parsed.query ?? "" };
    }
  } catch {
    // ignore
  }
  return { query: "" };
}

/** Hand a query to the search page, which opens on it (the palette's "Search all notes"). */
export function saveSearchQuery(query: string): void {
  saveSearchState(query);
}

function saveSearchState(query: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ query }));
  } catch {
    // ignore
  }
}

export function useGraphSearch() {
  const driveId = useSelectedDriveId();
  const [query, setQueryRaw] = useState(() => loadSearchState().query);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [topics, setTopics] = useState<TopicInfo[]>([]);
  const request = useMemo(() => ({ driveId, query }), [driveId, query]);
  const [completed, setCompleted] = useState<typeof request>();
  const loading = !!query.trim() && completed !== request;
  const [error, setError] = useState<string | null>(null);
  const endpoint = useMemo(() => resolveKnowledgeGraphEndpoint(), []);

  // Persist query to sessionStorage
  const setQuery = useCallback((q: string) => {
    setQueryRaw(q);
    if (!q.trim()) setResults([]);
    saveSearchState(q);
  }, []);

  // Fetch topics on mount for empty-state overview
  useEffect(() => {
    if (!driveId) return;
    let live = true;
    void graphqlFetch<{ knowledgeGraphTopics: TopicInfo[] }>(
      endpoint,
      TOPICS_QUERY,
      { driveId },
    ).then((data) => {
      if (live && data?.knowledgeGraphTopics) {
        setTopics(data.knowledgeGraphTopics);
      }
    });
    return () => {
      live = false;
    };
  }, [driveId, endpoint]);

  // Debounced search. One server call: knowledgeGraphSemanticSearch embeds
  // the query on the Switchboard (hybrid semantic+keyword fusion) and itself
  // degrades to keyword search when embeddings are unavailable. The browser
  // never loads the embedding model. The client-side keyword fallback below
  // only covers deployments too old to have the semanticSearch field.
  useEffect(() => {
    if (!query.trim()) return;
    const controller = new AbortController();
    const { signal } = controller;
    const executeSearch = async (q: string) => {
      if (!driveId) {
        setResults([]);
        setCompleted(request);
        return;
      }

      setError(null);

      const semantic = await fetchSemanticSearch(endpoint, driveId, q, 20, signal);
      if (signal.aborted) return;
      if (semantic) {
        setResults(semantic);
        setCompleted(request);
        return;
      }

      // Older deployment without the field — keyword fallback.
      const kw = await graphqlFetch<{
        knowledgeGraphFullSearch: SearchResult[];
      }>(endpoint, KEYWORD_SEARCH_QUERY, { driveId, query: q, limit: 20 }, signal);
      if (controller.signal.aborted) return;
      if (kw?.knowledgeGraphFullSearch) {
        setResults(kw.knowledgeGraphFullSearch);
      } else {
        setResults([]);
        setError("We couldn't search your vault. Please try again.");
      }
      setCompleted(request);
    };
    const timer = setTimeout(() => {
      void executeSearch(query);
    }, DEBOUNCE_MS);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [query, driveId, endpoint, request]);

  return {
    query,
    setQuery,
    results,
    topics,
    loading,
    error,
  };
}
