/**
 * Read one document's full state from the reactor.
 *
 * This is the transport half of `fetchDocOutcome` in `use-reactor-docs`,
 * lifted out so the chat's `read_document` tool and the caching hook issue the
 * same query. Two copies of this query would drift the moment either grew a
 * field.
 *
 * Two failure modes are kept distinct on purpose:
 *
 *  - **Transport failure** (network error, non-2xx) → *throws*. The caching
 *    hook treats this as "unreachable" and keeps the last good body, so a
 *    connection blip does not blank a row.
 *  - **Missing** (GraphQL error, no document, no state) → resolves `null`.
 *    The hook evicts on this, so a deleted document cannot ghost.
 *
 * Collapsing both into `null` would make a 502 look like a deletion.
 */
import { authedGraphQLFetch } from "./authed-fetch.js";
import { DOC_QUERY, documentFrom, type DocumentPayload, type RawDocument } from "./document-query.js";
import { resolveReactorEndpoint } from "./subgraph-endpoint.js";

export type { RawDocument } from "./document-query.js";

export async function fetchDocumentState(
  id: string,
): Promise<RawDocument | null> {
  const res = await authedGraphQLFetch(resolveReactorEndpoint(), {
    query: DOC_QUERY,
    variables: { id },
  });
  if (!res.ok) throw new Error(`reactor responded HTTP ${res.status}`);
  const json = (await res.json()) as DocumentPayload;
  return documentFrom(id, json);
}
