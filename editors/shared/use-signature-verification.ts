/**
 * Verify operation signatures lazily and remember the verdicts.
 *
 * A signature never changes, so verdicts are cached module-wide by the
 * tuple string: scrolling a history list or reopening a note re-verifies
 * nothing. Verification is a handful of milliseconds each; a list of a few
 * hundred operations settles well under a second.
 */
import { useEffect, useMemo, useState } from "react";
import {
  verifySignatureTuple,
  type VerificationResult,
} from "./verify-signature.js";

const cache = new Map<string, VerificationResult>();
const inFlight = new Map<string, Promise<VerificationResult>>();

export function verifyCached(
  signature: string | null,
): Promise<VerificationResult> {
  if (signature === null) return Promise.resolve({ status: "unsigned" });
  const hit = cache.get(signature);
  if (hit) return Promise.resolve(hit);
  const pending = inFlight.get(signature);
  if (pending) return pending;
  const p = verifySignatureTuple(signature).then((r) => {
    cache.set(signature, r);
    inFlight.delete(signature);
    if (r.status === "invalid" || r.status === "unsupported")
      console.warn("[vault] signature not confirmed:", r.reason);
    return r;
  });
  inFlight.set(signature, p);
  return p;
}

/**
 * Verdicts for a list of signatures, keyed by the caller's ids. Entries
 * appear as they settle; a missing key means "still checking".
 */
export function useSignatureVerification(
  items: ReadonlyArray<{ id: string; signature: string | null }>,
): Map<string, VerificationResult> {
  const [updates, setUpdates] = useState<{ items: typeof items; verdicts: Map<string, VerificationResult> }>();
  const initial = useMemo(() => {
    const next = new Map<string, VerificationResult>();
    for (const { id, signature } of items) {
      const hit = signature === null ? { status: "unsigned" as const } : cache.get(signature);
      if (hit) next.set(id, hit);
    }
    return next;
  }, [items]);

  useEffect(() => {
    let cancelled = false;
    const pending = [];
    for (const { id, signature } of items) {
      if (initial.has(id)) continue;
      pending.push(verifyCached(signature).then((result) => {
        if (cancelled) return;
        setUpdates((previous) => {
          const verdicts = new Map(previous?.items === items ? previous.verdicts : initial);
          verdicts.set(id, result);
          return { items, verdicts };
        });
      }));
    }
    void Promise.allSettled(pending);
    return () => {
      cancelled = true;
    };
  }, [items, initial]);

  return updates?.items === items ? updates.verdicts : initial;
}
