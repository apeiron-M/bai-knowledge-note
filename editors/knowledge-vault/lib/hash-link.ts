/**
 * Preserves and parses the URL fragment (`#...`) across vault boot, drive
 * loading, and Renown sign-in.
 *
 * Three layers outside the vault drop `window.location.hash`:
 *   1. Connect's canonical slug redirect (`redirectTo` in connect-core).
 *   2. `reopenUnresolvedDrive()` in `boot.ts` via `getPHNavigation().open()`.
 *   3. Renown sign-in redirect and `clearUserParamFromUrl()` via `setSearchParams()`.
 *
 * Stashing the fragment in `sessionStorage` at package load (and on the
 * sign-in gate) keeps it scoped to the current browser tab until the vault
 * opens and either navigates to the target document or restores the heading
 * anchor in place.
 */
import {
  extractDriveIdFromSlug,
  extractDriveSlugFromPath,
  extractNodeSlugFromPath,
} from "@powerhousedao/reactor-browser";

export type HashDocKind = "note" | "moc" | "source";

export type ParsedVaultHash =
  | {
      type: "document";
      kind: HashDocKind;
      documentType: string;
      label: string;
      id: string;
      heading?: string;
    }
  | {
      type: "heading";
      heading: string;
      raw: string;
    };

export type PendingHashLink = {
  /** Drive slug or id from `/d/<driveRef>` when the hash was captured. */
  driveRef: string;
  /** Resolved drive id, when known at capture time. */
  driveId?: string;
  /** Node slug from `/d/<driveRef>/<nodeSlug>`, if the link already named one. */
  nodeSlug?: string;
  /** Target document id when carrying a heading across a `#/<kind>/<id>#<heading>` redirect. */
  targetNodeId?: string;
  /** Raw `#...` fragment, always starting with `#`. */
  hash: string;
  at: number;
};

const STORAGE_KEY = "kv:pending-hash";
/** Enough for a user to finish Renown sign-in and return to the tab. */
export const PENDING_HASH_TTL_MS = 15 * 60_000;

const DOC_KINDS: Record<HashDocKind, { documentType: string; label: string }> =
  {
    note: { documentType: "bai/knowledge-note", label: "note" },
    moc: { documentType: "bai/moc", label: "map of content" },
    source: { documentType: "bai/source", label: "source" },
  };

const DOC_ROUTE = /^\/(note|moc|source)\/([^/#?]+)\/?(?:#(.+))?$/i;

/** In-memory fallback when `sessionStorage` is absent or blocked. */
let memoryFallback: PendingHashLink | null = null;

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Parse a URL fragment (`#...`).
 *
 * - `#/note/<id>`, `#/moc/<id>`, `#/source/<id>` (with optional `#<heading>`)
 *   resolve to a document in the vault.
 * - Any other non-empty fragment that does not start with `#/` is treated as
 *   a heading anchor.
 * - Unrecognised `#/...` paths return `null` (no new address scheme is invented).
 */
export function parseVaultHash(rawHash: string): ParsedVaultHash | null {
  const trimmed = rawHash.trim();
  if (!trimmed || trimmed === "#") return null;
  const body = trimmed.startsWith("#") ? trimmed.slice(1) : trimmed;
  if (!body) return null;

  if (body.startsWith("/")) {
    const match = DOC_ROUTE.exec(body);
    if (!match) return null;
    const kind = match[1].toLowerCase() as HashDocKind;
    const id = safeDecode(match[2]).trim();
    if (!id) return null;
    const heading = match[3] ? safeDecode(match[3]).trim() : undefined;
    const meta = DOC_KINDS[kind];
    return {
      type: "document",
      kind,
      documentType: meta.documentType,
      label: meta.label,
      id,
      heading: heading || undefined,
    };
  }

  return {
    type: "heading",
    heading: safeDecode(body),
    raw: trimmed.startsWith("#") ? trimmed : `#${trimmed}`,
  };
}

function getSessionStorage(): Storage | null {
  try {
    return typeof sessionStorage !== "undefined" ? sessionStorage : null;
  } catch {
    return null;
  }
}

function readRaw(): PendingHashLink | null {
  const storage = getSessionStorage();
  if (storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (!raw) return memoryFallback;
      const parsed = JSON.parse(raw) as Partial<PendingHashLink>;
      if (
        typeof parsed.driveRef === "string" &&
        typeof parsed.hash === "string" &&
        typeof parsed.at === "number"
      ) {
        return parsed as PendingHashLink;
      }
      return null;
    } catch {
      return memoryFallback;
    }
  }
  return memoryFallback;
}

export function stashPendingHash(
  entry: Omit<PendingHashLink, "at">,
  now = Date.now(),
): void {
  const normalized = entry.hash.startsWith("#") ? entry.hash : `#${entry.hash}`;
  if (normalized === "#") return;
  const record: PendingHashLink = { ...entry, hash: normalized, at: now };
  memoryFallback = record;
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Quota or private-mode error: keep the in-memory copy for this load.
  }
}

export function clearPendingHash(): void {
  memoryFallback = null;
  const storage = getSessionStorage();
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Best effort.
  }
}

function matchesDrive(
  entry: PendingHashLink,
  drive: { driveId?: string; driveSlug?: string },
): boolean {
  if (drive.driveId && entry.driveId && entry.driveId === drive.driveId) {
    return true;
  }
  if (drive.driveSlug && entry.driveRef === drive.driveSlug) {
    return true;
  }
  if (drive.driveId && entry.driveRef === drive.driveId) {
    return true;
  }
  if (drive.driveId) {
    const idFromRef = extractDriveIdFromSlug(entry.driveRef);
    if (idFromRef && idFromRef === drive.driveId) return true;
  }
  return false;
}

/**
 * Return the pending hash for this drive without consuming it, or `null` when
 * none exists, it belongs to another drive, or it has expired.
 */
export function peekPendingHash(
  drive: { driveId?: string; driveSlug?: string },
  now = Date.now(),
): PendingHashLink | null {
  const entry = readRaw();
  if (!entry) return null;
  if (now - entry.at > PENDING_HASH_TTL_MS) {
    clearPendingHash();
    return null;
  }
  if (!matchesDrive(entry, drive)) return null;
  return entry;
}

/**
 * Snapshot `window.location.hash` if the browser is currently on a drive URL
 * (`/d/<driveSlug>(/<nodeSlug>)?#<hash>`). Safe to call in tests where
 * `window.location` is only partially stubbed.
 */
export function captureLocationHash(driveId?: string, now = Date.now()): void {
  if (typeof window === "undefined") return;
  const loc = (window as { location?: { pathname?: string; hash?: string } })
    .location;
  const hash = loc?.hash ?? "";
  if (!hash || hash === "#") return;
  const pathname = loc?.pathname ?? "";
  const driveRef = extractDriveSlugFromPath(pathname);
  if (!driveRef) return;
  const nodeSlug = extractNodeSlugFromPath(pathname) || undefined;
  stashPendingHash({ driveRef, driveId, nodeSlug, hash }, now);
}

/**
 * Update the URL fragment in place without adding a history entry or dropping
 * TanStack Router's `history.state`, so the browser Back button keeps working.
 */
export function replaceLocationHash(hash: string): void {
  if (
    typeof window === "undefined" ||
    typeof window.history?.replaceState !== "function"
  ) {
    return;
  }
  const loc = window.location;
  const normalized =
    !hash || hash === "#" ? "" : hash.startsWith("#") ? hash : `#${hash}`;
  const nextUrl = `${loc.pathname}${loc.search}${normalized}`;
  window.history.replaceState(window.history.state, "", nextUrl);
  if (
    normalized &&
    typeof window.dispatchEvent === "function" &&
    typeof Event === "function"
  ) {
    window.dispatchEvent(new Event("hashchange"));
  }
}
