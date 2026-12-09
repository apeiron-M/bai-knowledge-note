/**
 * Where a Switchboard serves the package's knowledge-graph subgraph, and a
 * fetch that finds it on either side of the route's rename.
 *
 * Up to 1.0.54-dev.64 the subgraph's route was `/graphql/knowledgeGraph`. From
 * the conversion to a `Subgraph` class on, its name must be kebab-case, and the
 * name is the route: `/graphql/knowledge-graph`. An editor and a Switchboard do
 * not always run the same package version (the desktop app against a cloud
 * vault, a tab left open across a deployment), so a request tries the route
 * this editor was built for and, when the Switchboard answers 404 there, the
 * other one.
 *
 * No imports, so anything that fetches can use it without closing a cycle.
 */

export const KNOWLEDGE_GRAPH_ROUTE = "/graphql/knowledge-graph";
export const LEGACY_KNOWLEDGE_GRAPH_ROUTE = "/graphql/knowledgeGraph";

/** Endpoints (written with the current route) whose Switchboard serves the legacy route. */
const servesLegacyRoute = new Set<string>();

/** `url` with the legacy route in place of the current one; null when it is not the subgraph's URL. */
function legacyTwin(url: string): string | null {
  const at = url.indexOf(KNOWLEDGE_GRAPH_ROUTE);
  if (at === -1) return null;
  const rest = url.slice(at + KNOWLEDGE_GRAPH_ROUTE.length);
  // The route must end there: `/graphql/knowledge-graph-something` is another path.
  if (rest !== "" && rest[0] !== "?" && rest[0] !== "#") return null;
  return url.slice(0, at) + LEGACY_KNOWLEDGE_GRAPH_ROUTE + rest;
}

/**
 * `fetch` for the knowledge-graph subgraph. Any other URL goes straight to
 * `fetch`, so a helper that posts to several endpoints can call this for all
 * of them.
 *
 * A 404 on one route is retried on the other, and the route that answered is
 * remembered for that endpoint, in both directions: a Switchboard upgraded
 * while this page is open is found again on the current route. When neither
 * route exists the first answer is returned, so the caller reports the route
 * it asked for.
 */
export async function fetchKnowledgeGraph(
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const legacy = legacyTwin(url);
  if (legacy === null) return globalThis.fetch(url, init);

  const legacyFirst = servesLegacyRoute.has(url);
  const first = legacyFirst ? legacy : url;
  const second = legacyFirst ? url : legacy;

  const response = await globalThis.fetch(first, init);
  if (response.status !== 404) return response;

  const retry = await globalThis.fetch(second, init);
  if (retry.status === 404) return response;

  if (second === legacy) servesLegacyRoute.add(url);
  else servesLegacyRoute.delete(url);
  return retry;
}

/** For tests: forget which endpoints serve the legacy route. */
export function resetKnowledgeGraphRoutes(): void {
  servesLegacyRoute.clear();
}
