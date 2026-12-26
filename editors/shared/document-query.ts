/**
 * The query for one document's full state, and what its answer means. Apart
 * from the request itself (document-state.ts) so that the Switchboard, which
 * asks itself instead of over HTTP, reads documents the same way.
 */
export interface RawDocument {
  id: string;
  name: string | null;
  documentType: string | null;
  createdAtUtcIso: string | null;
  lastModifiedAtUtcIso: string | null;
  state: Record<string, unknown>;
}

export const DOC_QUERY = `
  query DocState($id: String!) {
    document(idOrSlug: $id) {
      document {
        id
        name
        documentType
        createdAtUtcIso
        lastModifiedAtUtcIso
        state
      }
    }
  }
`;

export type DocumentPayload = {
  data?: {
    document?: {
      document?: {
        id?: string;
        name?: string | null;
        documentType?: string | null;
        createdAtUtcIso?: string | null;
        lastModifiedAtUtcIso?: string | null;
        state?: unknown;
      } | null;
    } | null;
  };
  errors?: unknown[];
};

/** The document an answer holds; null when it is missing. */
export function documentFrom(id: string, json: DocumentPayload): RawDocument | null {
  if (json.errors?.length) return null;
  const doc = json.data?.document?.document;
  if (!doc?.state) return null;

  // Some reactor builds serialise `state` as a JSON string; others send an
  // object. Normalise so callers never have to check.
  let state: Record<string, unknown>;
  if (typeof doc.state === "string") {
    try {
      state = JSON.parse(doc.state) as Record<string, unknown>;
    } catch {
      return null;
    }
  } else {
    state = doc.state as Record<string, unknown>;
  }

  return {
    id: doc.id ?? id,
    name: doc.name ?? null,
    documentType: doc.documentType ?? null,
    createdAtUtcIso: doc.createdAtUtcIso ?? null,
    lastModifiedAtUtcIso: doc.lastModifiedAtUtcIso ?? null,
    state,
  };
}
