/**
 * The one place a browser request to the reactor attaches its identity.
 *
 * The vault talks to the Switchboard itself rather than through Connect's
 * reactor, because remote-first exists to dodge Chrome's per-value IndexedDB
 * cap: its reads are raw GraphQL, and its writes go through its own
 * `GraphQLReactorClient` (vault-client.ts), whose requests carry this bearer.
 * That is why the bearer is attached here rather than inherited from Connect.
 *
 * Two properties are load-bearing:
 *
 * - The token carries **no `aud` claim**. The Switchboard's verifier rejects a
 *   token that declares an audience unless the server has an app address
 *   configured, so `ambientRenownTokenProvider` is used as-is rather than
 *   minting one with an audience. Powerhouse 6.4 turns this round: its hosts
 *   refuse a bearer that names no audience, so at that upgrade this provider
 *   must pass the Switchboard as `target.aud`.
 * - A missing token omits the header entirely rather than sending
 *   `Bearer undefined`. `AuthService.verifyBearer` treats an absent header as
 *   an anonymous caller (no 401), while a malformed one is a hard 401 — so an
 *   unauthenticated read still reaches the policy and fails with the right
 *   error.
 */
import { ambientRenownTokenProvider } from "@powerhousedao/reactor-browser";
import { getHostConfig } from "./host-config.js";
import { fetchKnowledgeGraph } from "./knowledge-graph-route.js";

export type TokenProvider = () => Promise<string | undefined>;

/**
 * Reads the ambient Renown session (`window.ph`) on every call, so a login that
 * happens after module load is picked up without a reload.
 */
export const getBearerToken: TokenProvider = async () => {
  // A desktop host holds the sign-in itself (host-config.ts); Connect's ambient
  // session never exists there, so it is not consulted — an open local engine
  // gets no header, which is the anonymous caller it expects.
  const host = getHostConfig();
  if (host?.kind === "desktop") {
    if (!host.bearer) return undefined;
    try {
      return await host.bearer();
    } catch {
      return undefined;
    }
  }
  try {
    return await ambientRenownTokenProvider();
  } catch {
    return undefined;
  }
};

/**
 * The JSON headers a reactor request needs, plus the bearer when one exists.
 *
 * Preferred at call sites whose body shape is already established — swapping
 * one `headers:` line is a far smaller change than restructuring the call, and
 * it keeps every request's query/variables exactly as written. Use
 * `authedGraphQLFetch` for new code.
 *
 * Only for the reactor and its subgraphs. The chat's OpenRouter and
 * OpenAI-compatible calls must NOT receive this: sending a Renown credential to
 * a third-party endpoint would leak it.
 */
export async function authHeaders(
  tokenProvider: TokenProvider = getBearerToken,
): Promise<Record<string, string>> {
  const token = await tokenProvider();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** POST a GraphQL body, carrying the caller's bearer when one is available. */
export async function authedGraphQLFetch(
  endpoint: string,
  body: unknown,
  tokenProvider: TokenProvider = getBearerToken,
): Promise<Response> {
  const token = await tokenProvider();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetchKnowledgeGraph(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}
