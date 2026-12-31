/**
 * Operation history of one document, from the reactor.
 *
 * Refetches when the document's global revision changes (the editor's own
 * dispatches and background revalidations both move it) and when the live
 * change feed announces an update to this document — so an agent's edit
 * shows up in a History tab within a second of landing.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  fetchDocumentOperations,
  type DocumentOperation,
} from "./document-revisions.js";
import { resolveReactorEndpoint } from "./subgraph-endpoint.js";
import { vaultError } from "./vault-error.js";
import { debounced, onVaultRemoteChange } from "./vault-live.js";

export type UseDocumentRevisionsResult = {
  operations: DocumentOperation[];
  isLoading: boolean;
  error: string | null;
  refetch: () => void;
};

export function useDocumentRevisions(
  documentId: string | undefined,
  revisionKey: number,
): UseDocumentRevisionsResult {
  const [tick, setTick] = useState(0);
  const request = useMemo(() => ({ documentId, revisionKey, tick }), [documentId, revisionKey, tick]);
  const [result, setResult] = useState<{
    request: typeof request;
    operations: DocumentOperation[];
    error: string | null;
  }>();
  // Closing history also drops the result, even if the same document reopens.
  if (result && result.request.documentId !== documentId) setResult(undefined);
  const [empty] = useState<DocumentOperation[]>([]);
  const operations = documentId && result?.request.documentId === documentId ? result.operations : empty;
  const isLoading = !!documentId && result?.request !== request;
  const error = result?.request === request ? result.error : null;

  const refetch = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!documentId) return;
    let cancelled = false;
    fetchDocumentOperations(resolveReactorEndpoint(), documentId)
      .then((ops) => {
        if (cancelled) return;
        setResult({ request, operations: ops, error: null });
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setResult((previous) => ({
          request,
          operations: previous?.request.documentId === documentId ? previous.operations : [],
          error: vaultError(e, "load the history"),
        }));
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, request]);

  useEffect(() => {
    if (!documentId) return;
    // One history read is up to 20 sequential pages carrying every
    // operation's full input — for a source that includes the entire source
    // text. An agent's `docs apply` announces one event PER OPERATION, so
    // refetching per event meant tens of paged reads for a single write
    // burst. `debounced` carries a max-wait ceiling, so a sustained firehose
    // still refreshes on a steady cadence rather than starving the trailing
    // edge forever (the failure e4f5f94 fixed for the change feed).
    const refetchSoon = debounced(() => setTick((t) => t + 1), 1_000);
    return onVaultRemoteChange((change) => {
      if (change.documents.some((d) => d.id === documentId)) refetchSoon();
    });
  }, [documentId]);

  return { operations, isLoading, error, refetch };
}
