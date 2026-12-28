/**
 * Opens a note, map of content, or source addressed after `#`, and restores a
 * `#<heading>` fragment dropped by Connect's router, drive reload, or Renown
 * sign-in.
 *
 * Uses Connect's own `setSelectedNode(id, { replace: true })` so the address
 * bar settles on the vault's canonical URL and the browser Back button returns
 * to where the reader came from instead of looping on the `#` link.
 */
import { useEffect, useState } from "react";
import {
  extractNodeSlugFromPath,
  setSelectedNode,
} from "@powerhousedao/reactor-browser";
import { authHeaders } from "../../shared/authed-fetch.js";
import { isBrowserHost } from "../../shared/host-config.js";
import { notify } from "../../shared/notify.js";
import { resolveReactorEndpoint } from "./subgraph-endpoint.js";
import {
  clearPendingHash,
  parseVaultHash,
  peekPendingHash,
  replaceLocationHash,
  stashPendingHash,
} from "../lib/hash-link.js";

export type HashLinkNode = {
  id: string;
  documentType: string;
};

export type DocumentReadVerdict = "allowed" | "forbidden" | "missing";

const DOC_PROBE = `query HashLinkProbe($id: String!) {
  document(idOrSlug: $id) { document { id } }
}`;

async function defaultCheckReadable(id: string): Promise<DocumentReadVerdict> {
  if (isBrowserHost() || typeof fetch !== "function") return "allowed";
  try {
    const res = await fetch(resolveReactorEndpoint(), {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ query: DOC_PROBE, variables: { id } }),
    });
    if (res.status === 403 || res.status === 401) return "forbidden";
    if (!res.ok) return "allowed";
    const json = (await res.json()) as {
      data?: { document?: { document?: { id?: string } | null } | null };
      errors?: { extensions?: { code?: string } }[];
    };
    const code = json.errors?.[0]?.extensions?.code;
    if (code === "FORBIDDEN" || code === "UNAUTHENTICATED") return "forbidden";
    if (code === "NOT_FOUND") return "missing";
    if (!json.errors?.length && json.data?.document?.document === null) {
      return "missing";
    }
    return "allowed";
  } catch {
    // Do not block opening a document already listed in the drive tree when
    // the probe itself cannot reach the network.
    return "allowed";
  }
}

export function useHashLink(options: {
  driveId: string | undefined;
  driveSlug: string | undefined;
  fileNodes: readonly HashLinkNode[];
  selectedNodeId: string | undefined;
  treeLoaded: boolean;
  checkReadable?: (id: string) => Promise<DocumentReadVerdict>;
}): void {
  const {
    driveId,
    driveSlug,
    fileNodes,
    selectedNodeId,
    treeLoaded,
    checkReadable = defaultCheckReadable,
  } = options;
  const [hashTick, setHashTick] = useState(0);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function"
    ) {
      return;
    }
    const onHashChange = () => setHashTick((n) => n + 1);
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!driveId || typeof window === "undefined") return;

    const rawLive = window.location?.hash ?? "";
    const liveHash = rawLive && rawLive !== "#" ? rawLive : "";
    const pending = peekPendingHash({ driveId, driveSlug });

    const rawHash = liveHash || pending?.hash || "";
    if (!rawHash) return;
    const fromPending = !liveHash && Boolean(pending);

    const parsed = parseVaultHash(rawHash);
    if (!parsed) {
      if (fromPending) clearPendingHash();
      return;
    }

    if (parsed.type === "heading") {
      if (!fromPending) {
        if (pending && pending.hash === liveHash) clearPendingHash();
        return;
      }
      if (!pending) return;

      if (pending.targetNodeId) {
        if (selectedNodeId !== pending.targetNodeId) return;
        clearPendingHash();
        replaceLocationHash(pending.hash);
        return;
      }

      if (pending.nodeSlug) {
        if (selectedNodeId) {
          clearPendingHash();
          replaceLocationHash(pending.hash);
          return;
        }
        const currentNodeSlug = extractNodeSlugFromPath(
          window.location?.pathname ?? "",
        );
        if (!currentNodeSlug) {
          if (!treeLoaded) return;
          clearPendingHash();
          notify(
            "warning",
            "Could not open that link",
            "That item may have been deleted, or you may not have permission to view it.",
          );
        }
        return;
      }

      clearPendingHash();
      replaceLocationHash(pending.hash);
      return;
    }

    // Document hash route: #/note/<id>, #/moc/<id>, #/source/<id>
    if (selectedNodeId === parsed.id) {
      clearPendingHash();
      replaceLocationHash(parsed.heading ? `#${parsed.heading}` : "");
      return;
    }

    const node = fileNodes.find(
      (n) => n.id === parsed.id && n.documentType === parsed.documentType,
    );
    if (!node) {
      if (!treeLoaded) return;
      clearPendingHash();
      if (liveHash) replaceLocationHash("");
      notify(
        "warning",
        `Could not open that ${parsed.label}`,
        "It may have been deleted, or you may not have permission to view it.",
      );
      return;
    }

    let live = true;
    void checkReadable(node.id).then((verdict) => {
      if (!live) return;
      if (verdict === "forbidden") {
        clearPendingHash();
        if (window.location?.hash) replaceLocationHash("");
        notify(
          "warning",
          `You do not have permission to view that ${parsed.label}`,
          "The vault was opened instead.",
        );
        return;
      }
      if (verdict === "missing") {
        clearPendingHash();
        if (window.location?.hash) replaceLocationHash("");
        notify(
          "warning",
          `Could not open that ${parsed.label}`,
          "It may have been deleted, or you may not have permission to view it.",
        );
        return;
      }
      if (parsed.heading) {
        stashPendingHash({
          driveRef: driveSlug ?? driveId,
          driveId,
          targetNodeId: node.id,
          hash: `#${parsed.heading}`,
        });
      } else {
        clearPendingHash();
      }
      setSelectedNode(node.id, { replace: true });
    });

    return () => {
      live = false;
    };
  }, [
    driveId,
    driveSlug,
    fileNodes,
    selectedNodeId,
    treeLoaded,
    checkReadable,
    hashTick,
  ]);
}
