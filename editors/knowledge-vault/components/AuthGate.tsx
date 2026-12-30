/**
 * Says why the vault is not readable, instead of leaving a console full of
 * FORBIDDEN to speak for it.
 *
 * There are three distinct failures behind one server message, and conflating
 * them is what makes an authorization error feel like a broken app:
 *
 *   - **Anonymous.** No Renown session at all. The fix is to sign in, so the
 *     gate offers that and nothing else.
 *   - **Authenticated but unauthorized.** A real identity holding no grant.
 *     Signing in again cannot help; the fix is for an administrator to grant
 *     the address, so the gate shows the address, ready to copy, and says who
 *     to ask.
 *   - **Unreachable or misconfigured.** The Switchboard is down, or has
 *     authorization switched off entirely (in which case the auth subgraph is
 *     not even registered). Neither is the user's fault and neither is fixed by
 *     signing in, so they are reported as themselves.
 *
 * The distinction is drawn from `userDocumentPermissions`, which answers about
 * the *caller* and so is the one query a would-be reader is allowed to run.
 * `documentAccess` would be the natural thing to ask and is the wrong choice:
 * it requires ADMIN, so it fails for precisely the people this gate exists to
 * explain things to.
 *
 * Being permitted to read is deliberately NOT inferred from
 * `userDocumentPermissions` being non-empty. A supreme admin from the server's
 * ADMINS list holds no grant rows at all, and an unprotected drive is readable
 * by anyone — so the gate probes the drive itself and treats a successful read
 * as the answer. The permission list is only used to explain a refusal.
 */
import { useMemo, useEffect, useState } from "react";
import {
  RenownAuthButton,
  useSelectedDriveId,
  useSelectedDriveSafe,
} from "@powerhousedao/reactor-browser";
import { VaultLoader } from "../../shared/vault-loader.js";
import { authHeaders } from "../../shared/authed-fetch.js";
import { useVaultIdentity } from "../../shared/use-vault-identity.js";
import { notifyUnauthorized } from "../../shared/notify.js";
import { resolveReactorEndpoint } from "../../shared/subgraph-endpoint.js";
import { captureLocationHash } from "../lib/hash-link.js";

type Verdict =
  | { kind: "checking" }
  | { kind: "allowed" }
  | { kind: "anonymous" }
  | { kind: "unauthorized"; address: string }
  | { kind: "unreachable"; detail: string };

const CHECKING: Verdict = { kind: "checking" };

const DRIVE_PROBE = `query Probe($id: String!) {
  documentIncomingRelationships(targetIdOrSlug: $id, relationshipType: "child") { items { id } }
}`;

/**
 * A read on the drive is the honest test: it is exactly the check every other
 * read in the app will face, so a pass here means the app works rather than
 * merely that some grant row exists. It asks for the drive's parents because a
 * drive has none; asking for the drive makes the server load its documents too.
 */
async function probeDrive(driveId: string): Promise<Verdict> {
  let res: Response;
  try {
    res = await fetch(resolveReactorEndpoint(), {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ query: DRIVE_PROBE, variables: { id: driveId } }),
    });
  } catch (err) {
    return {
      kind: "unreachable",
      detail: err instanceof Error ? err.message : String(err),
    };
  }

  // REQUIRE_AUTHENTICATED_CALLER answers 401 before any resolver runs, and an
  // expired credential answers 401 too — both mean "sign in", not "ask for
  // access".
  if (res.status === 401) return { kind: "anonymous" };
  if (!res.ok) {
    return { kind: "unreachable", detail: `Switchboard returned HTTP ${res.status}` };
  }

  const json = (await res.json()) as {
    data?: { documentIncomingRelationships?: { items?: unknown } | null };
    errors?: { message?: string; extensions?: { code?: string } }[];
  };

  const err = json.errors?.[0];
  if (!err) {
    return Array.isArray(json.data?.documentIncomingRelationships?.items)
      ? { kind: "allowed" }
      : { kind: "unreachable", detail: "The drive was not found on this Switchboard." };
  }

  const code = err.extensions?.code;
  if (code === "UNAUTHENTICATED") return { kind: "anonymous" };
  if (code === "FORBIDDEN") return { kind: "unauthorized", address: "" };
  return { kind: "unreachable", detail: err.message ?? "Unknown error." };
}

export function AuthGate({ children }: { children: React.ReactNode }) {
  const driveId = useSelectedDriveId();
  const [drive] = useSelectedDriveSafe();
  // The vault's own name, as the desktop app's loader said it a moment ago.
  const driveName = (drive?.state as { global?: { name?: string } } | undefined)?.global?.name || drive?.header.name;
  // The identity exposes the address directly; there is no `isAuthenticated`,
  // and the presence of an address is the same question. Under a desktop host
  // the address is the host's (signed in from the app's Settings).
  const { address: renownAddress, ensName, hosted } = useVaultIdentity();
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState(false);

  const isAuthenticated = renownAddress !== undefined;
  const address = renownAddress ?? "";

  const request = useMemo(() => ({ driveId, address, isAuthenticated, attempt }), [driveId, address, isAuthenticated, attempt]);
  const [answer, setAnswer] = useState<{ request: typeof request; verdict: Verdict }>();
  const verdict: Verdict = answer?.request === request ? answer.verdict : CHECKING;
  const check = () => setAttempt((n) => n + 1);

  useEffect(() => {
    if (!driveId) return;
    let live = true;
    void probeDrive(driveId).then((result) => {
      if (!live) return;
      // A signed-in caller can get a 401 or a 403. Both need the
      // administrator card with the address that earned the refusal.
      let next: Verdict = result;
      if (!isAuthenticated && result.kind === "unauthorized") next = { kind: "anonymous" };
      if (isAuthenticated && (result.kind === "anonymous" || result.kind === "unauthorized")) {
        next = { kind: "unauthorized", address };
      }
      setAnswer({ request, verdict: next });
    });
    return () => {
      live = false;
    };
  }, [request, driveId, address, isAuthenticated]);

  // Keep any `#...` fragment across the Renown sign-in redirect and its
  // post-return `?user=` cleanup, both of which drop the hash.
  useEffect(() => {
    if (verdict.kind !== "allowed") captureLocationHash(driveId);
  }, [verdict.kind, driveId]);

  // Say it as well as show it: a toast is what a user notices right after
  // signing in, while the card below (or behind a tab) is easy to miss.
  useEffect(() => {
    if (verdict.kind === "unauthorized") notifyUnauthorized();
  }, [verdict]);

  if (!driveId || verdict.kind === "allowed") return <>{children}</>;

  if (verdict.kind === "checking") {
    return (
      <div className="flex h-full">
        <VaultLoader label={driveName ? `Opening ${driveName}…` : "Opening the vault…"} slow="Still checking that you can open this vault." />
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-center p-8">
      <div
        className="w-full max-w-md rounded-lg border p-6"
        style={{
          borderColor: "var(--bai-border)",
          backgroundColor: "var(--bai-surface)",
        }}
      >
        {verdict.kind === "anonymous" ? (
          <>
            <h1 className="text-base font-semibold">Sign in to open this vault</h1>
            <p className="mt-2 text-sm opacity-80">
              This vault is protected, so it needs to know who you are before it
              will serve any note. Signing in uses your Renown identity — no
              password, and nothing is shared with the vault beyond your wallet
              address.
            </p>
            <div className="mt-4">
              {hosted ? (
                <p className="text-sm opacity-80">
                  Sign in from the app's Settings › Identity, then come back to this vault.
                </p>
              ) : (
                <RenownAuthButton />
              )}
            </div>
          </>
        ) : verdict.kind === "unauthorized" ? (
          <>
            <h1 className="text-base font-semibold">
              Your credential is not authorised
            </h1>
            <p className="mt-2 text-sm opacity-80">
              You are signed in, but this vault did not accept your credential.
              Signing in again will not change that — please contact an
              administrator to be granted access.
            </p>
            {verdict.address ? (
              <div className="mt-3">
                <p className="text-xs opacity-60">
                  Send them this address{ensName ? ` (${ensName})` : ""}:
                </p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(verdict.address);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="mt-1 w-full rounded-md border px-2 py-1.5 text-left font-mono text-xs"
                  style={{ borderColor: "var(--bai-border)" }}
                  title="Copy to clipboard"
                >
                  {copied ? "Copied ✓" : verdict.address}
                </button>
              </div>
            ) : null}
            <button
              type="button"
              onClick={check}
              className="mt-4 text-xs underline opacity-70"
            >
              Check again
            </button>
          </>
        ) : (
          <>
            <h1 className="text-base font-semibold">
              Could not reach the vault
            </h1>
            <p className="mt-2 text-sm opacity-80">
              This is not a permissions problem — the Switchboard did not answer
              the way it should. It may be restarting, or authorization may be
              configured differently than the app expects.
            </p>
            <p
              className="mt-3 rounded-md border px-2 py-1.5 font-mono text-xs opacity-70"
              style={{ borderColor: "var(--bai-border)" }}
            >
              {verdict.detail}
            </p>
            <button
              type="button"
              onClick={check}
              className="mt-4 text-xs underline opacity-70"
            >
              Try again
            </button>
          </>
        )}
      </div>
    </div>
  );
}
