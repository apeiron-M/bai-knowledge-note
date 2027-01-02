/**
 * Package-load bootstrap for remote-first mode.
 *
 * WHY THIS EXISTS
 * `useRemoteFirst()` runs inside the vault editor, so it can only take effect
 * once that editor mounts — and the editor cannot mount until Connect has
 * loaded the drive, which means replicating it. For a large vault that
 * replication is exactly what remote-first exists to prevent. Observed on a
 * cold add of a 1,112-document drive: the sync inbox dead-lettered every
 * document with `ChannelError[inbox]: Dependency cycle detected`, the drive
 * never finished loading, the editor never mounted, and remote-first therefore
 * never engaged. Remote-first was gated behind the failure it was built to
 * avoid.
 *
 * So the neutralisation has to happen at package load, before Connect attempts
 * replication. This module is React-free on purpose: it reads the sync manager
 * off `window.ph` (the same place reactor-browser's `useSync` reads it from)
 * rather than through a hook, so it can run from the package entry point.
 *
 * It is deliberately conservative:
 * - no-op outside a browser, so the node/reactor build is unaffected;
 * - only touches drives whose `preferredEditor` is the vault app, established
 *   by asking the Switchboard directly: local state may itself be
 *   mid-replication, so it is only believed when it names another app, and
 *   only while sync can still correct it;
 * - idempotent per drive, and safe to run alongside `useRemoteFirst()`, which
 *   still owns drive hydration and selected-document freshness.
 */
import { PollBehavior } from "@powerhousedao/reactor";
import { authHeaders, getBearerToken } from "../../shared/authed-fetch.js";
import {
  createRemoteMemory,
  driveUrlFromSearch,
  type RememberedRemote,
  type RemoteMemory,
  type StorageLike,
} from "./remote-memory.js";
import {
  hasDrive,
  isVaultDriveInfo,
  presentationOf,
  stubFromDriveInfo,
  stubFromPresentation,
  VAULT_APP_ID,
  type DriveInfo,
  type DriveLike,
} from "./drive-stub.js";
import { hasVaultHydrator } from "../../shared/vault-pull.js";
import { channelIds, signedInAddress } from "./channel-ids.js";
import { enableRemoteFirst } from "./remote-first.js";
import {
  hideDriveLoading,
  showDriveLoading,
} from "./drive-loading-indicator.js";
import { captureLocationHash } from "./hash-link.js";
import { resolveReactorEndpoint } from "../hooks/subgraph-endpoint.js";

/**
 * Sentinel filter that leaves the channel registered but delivering nothing.
 *
 * Do NOT relax this to sync "just the drive document": that was measured and
 * rejected. Replaying the drive's operation history with per-revision keyframes
 * of a large node state serialises past Chrome's 127 MiB-per-IndexedDB-value
 * cap (a 170 MB persist attempt) and its op stream trips the inbox scheduler's
 * dependency-cycle dead letters. Connect gets the drive's contents from
 * `hydrateDriveSnapshot` below instead of from sync.
 */
const SYNC_NOTHING = "remote-first-sync-nothing";

import { isBrowserHost, isDesktopHost } from "../../shared/host-config.js";
import { connectRunsRemoteClient } from "../../shared/connect-client-mode.js";
import {
  extractDriveIdFromSlug,
  extractDriveSlugFromPath,
  extractNodeSlugFromPath,
  findDriveBySlug,
  getPHStore,
  setDrives,
  subscribePHStore,
  syncSelectionFromPath,
  trackDriveArrival,
} from "@powerhousedao/reactor-browser";

const POLL_MS = 400;
/** A failed adoption is retried after 1 s, 2 s, 4 s … capped at 30 s — not on the next tick. */
const RETRY_BASE_MS = 1_000;
const RETRY_MAX_MS = 30_000;
/** Earliest time (ms since epoch) a drive may be adopted again, by driveId. */
const retryAt = new Map<string, number>();
/** Consecutive failures per drive, for the backoff exponent. */
const failures = new Map<string, number>();
/** Refresh the drive snapshot on this cadence until the editor takes over. */
/**
 * How often the drive snapshot is re-read as a safety net.
 *
 * Was 30s, which re-downloaded the whole drive document — ~300 kB on a
 * 1,500-node drive, so roughly 36 MB an hour per open tab — to detect changes
 * that usually had not happened. The `documentChanges` subscription is the
 * real-time path; this is only the backstop for when it drops, so it does not
 * need to be fast. Paired with the cheap freshness check below, an unchanged
 * drive now costs a few hundred bytes instead of 300 kB.
 */
const HYDRATE_MS = 180_000;
/** The start is over after this long: from then on the page only looks now and then. */
const MAX_WAIT_MS = 120_000;
/** How often a seen page looks for plain channels after its start: in memory, no question. */
const LATE_LOOK_MS = 30_000;
/** A drive is named in the console after this many failures in a row, once. */
const WARN_AFTER = 5;

let started = false;
const claimed = new Set<string>();
/** Claimed drives the Switchboard did not show this session: asked for again after a sign-in. */
const unseen = new Set<string>();
/**
 * Remote clients for the drives adopted on this page, keyed by driveId. Kept so
 * a Renown session change can re-read each drive without building a fresh
 * client (or swapping the global reactor again).
 */
const adoptedClients = new Map<
  string,
  { get: (id: string) => Promise<unknown> }
>();

/**
 * How long after the sync manager first appears before a remembered drive
 * missing from `sync.list()` counts as dropped. `startup()` fills the list
 * asynchronously, one `channel.init()` at a time; acting on a half-built list
 * would re-add a remote the manager is about to add itself.
 */
const RECOVERY_GRACE_MS = 3_000;
/**
 * How long after a Renown change to wait before re-reading drives. A login
 * emits several updates (status, user, token); coalescing them avoids a burst
 * of probes.
 */
const SESSION_RECOVERY_DEBOUNCE_MS = 300;
let syncSeenAt: number | null = null;
let recovering = false;
let shareLinkReplayed = false;
/** Drives whose read probe was refused this page: signed in, but not granted. */
const refused = new Set<string>();
/**
 * Per-drive backoff when `probeDriveReadable` returns `"unreachable"`, so the
 * 400 ms boot sweep does not fire a `POST /r` probe storm for 2 minutes.
 */
const unreachableBackoff = new Map<
  string,
  { until: number; delayMs: number }
>();
const UNREACHABLE_BACKOFF_MIN_MS = 5_000;
/** Short: the boot sweep itself gives up after two minutes. */
const UNREACHABLE_BACKOFF_MAX_MS = 15_000;
/** Drives already shown as a locked tile this page, so the log line is said once. */
const stubbed = new Set<string>();
let shareLinkStubbed = false;

let memory: RemoteMemory | null = null;
/**
 * The cross-page memory of adopted drives (see remote-memory.ts). Falls back
 * to a page-scoped map when localStorage is absent or throws, so the memory
 * can never be the reason boot fails.
 */
function remoteMemory(): RemoteMemory {
  if (memory) return memory;
  let storage: StorageLike;
  try {
    storage = globalThis.localStorage;
    storage.getItem("remote-first:probe");
  } catch {
    const map = new Map<string, string>();
    storage = {
      getItem: (k) => map.get(k) ?? null,
      setItem: (k, v) => void map.set(k, v),
      removeItem: (k) => void map.delete(k),
    };
  }
  memory = createRemoteMemory(storage);
  return memory;
}

type Remote = {
  // `meta` and `collectionId` are typed optional on purpose: these objects
  // cross the worker RPC boundary as structured clones, so the runtime shape is
  // not guaranteed to match the declared one. The optional chaining below is
  // load-bearing, not defensive noise.
  meta?: {
    /** The channel id the Switchboard knows this remote by (see channel-ids.ts). */
    id?: string;
    name: string;
    collectionId?: { driveId?: string };
    filter: { documentId: string[]; scope?: string[]; branch?: string };
    channelConfig: unknown;
    options: unknown;
  };
  channel?: { poller?: { pause?: () => void } };
};

type SyncManager = {
  list: () => Remote[];
  remove: (name: string) => Promise<unknown>;
  add: (...args: unknown[]) => Promise<unknown>;
};

function syncManager(): SyncManager | undefined {
  return (
    globalThis as unknown as {
      ph?: {
        reactorClientModule?: {
          reactorModule?: { syncModule?: { syncManager?: SyncManager } };
        };
      };
    }
  ).ph?.reactorClientModule?.reactorModule?.syncModule?.syncManager;
}

/** The address of a drive on the Switchboard, by id or slug. */
function driveAddress(ref: string): string {
  const origin = resolveReactorEndpoint().replace(/\/graphql$/, "");
  return `${origin || window.location.origin}/d/${encodeURIComponent(ref)}`;
}

/**
 * The drive's info, read as the signed-in user. Null when the drive is not
 * there or this session may not read it; throws when the Switchboard gave no
 * answer, so the caller can try again.
 *
 * Not GraphQL's `document()`: that loads every child of the drive as well.
 */
async function readDriveInfo(ref: string): Promise<DriveInfo | null> {
  const res = await fetch(driveAddress(ref), { headers: await authHeaders() });
  if (!res.ok && res.status !== 404) throw new Error(`HTTP ${res.status}`);
  // A 404 of the drive route is JSON. A starting Switchboard or a proxy sends
  // a page instead, which says nothing about the drive: parsing it throws.
  const info = (await res.json()) as Partial<DriveInfo>;
  if (res.status === 404) return null;
  if (typeof info.id !== "string") throw new Error("Not a drive's info");
  return info as DriveInfo;
}

function deliversNothing(filter: { documentId: string[] }): boolean {
  return (
    filter.documentId.length === 1 && filter.documentId[0] === SYNC_NOTHING
  );
}

/**
 * Whether Connect lists this drive with another app. Not believed when the
 * channel delivers nothing: an old copy would then never be corrected.
 */
function listedWithOtherApp(driveId: string, remote: Remote): boolean {
  if (!remote.meta || deliversNothing(remote.meta.filter)) return false;
  const listed = currentDrives().find((d) => d.header.id === driveId);
  const app = listed?.header.meta?.preferredEditor;
  return Boolean(app) && app !== VAULT_APP_ID;
}

/** Vaults whose snapshot is being refreshed by a timer: one is enough. */
const refreshed = new Set<string>();
const quieting = new Map<string, Promise<string | undefined>>();

/**
 * Leave a vault's drive with one channel, which delivers nothing. Resolves to
 * that channel's name. Connect adds every drive with a plain channel, which
 * copies all of it, and may add a second one later. The editor calls this too:
 * both then wait for the same run.
 */
export function quietDrive(driveId: string): Promise<string | undefined> {
  const running = quieting.get(driveId);
  if (running) return running;
  const run = replaceChannels(driveId).finally(() => quieting.delete(driveId));
  quieting.set(driveId, run);
  return run;
}

async function replaceChannels(driveId: string): Promise<string | undefined> {
  const sync = syncManager();
  const own = (sync?.list() ?? []).flatMap(({ meta, channel }) =>
    meta?.collectionId?.driveId === driveId ? [{ meta, channel }] : [],
  );
  if (!sync || own.length === 0) return undefined;
  // None of them may ask any more, also when what follows fails. The quiet one
  // neither: Connect keeps its filter in the browser but not its cadence, so
  // after each load of the page it asks every two seconds again, for nothing.
  for (const { channel } of own) channel?.poller?.pause?.();
  const kept = own.find(({ meta }) => deliversNothing(meta.filter));
  let name = kept?.meta.name;
  if (kept) {
    // A working neutralised channel: remember its id, so a later re-add (a
    // tokenless boot that drops it, see recover()) reuses this server remote
    // rather than creating another. See channel-ids.ts.
    channelIds().adopt(driveId, signedInAddress(), kept.meta.id);
  } else {
    // The quiet channel comes first, under a name of its own: a drive without
    // any channel is a local one to Connect, which then may add a plain one
    // again. And a plain channel that is still starting takes whatever has its
    // name with it when that start fails.
    const { meta } = own[0];
    const branch = meta.filter.branch || "main";
    const { DriveCollectionId } =
      await import("@powerhousedao/reactor-browser");
    name = `remote-first:${driveId}`;
    await sync.add(
      name,
      DriveCollectionId.forDrive(driveId, branch),
      meta.channelConfig,
      { documentId: [SYNC_NOTHING], scope: meta.filter.scope, branch },
      // A channel scoped to SYNC_NOTHING has nothing to fetch, so leaving the
      // cadence at its default (PollBehavior.Auto) spends a request a second
      // on an empty outbox — measured at 136 requests and 3.2 MB in one
      // session, all of it `outboxAck: 0, outboxLatest: 0`. Manual stops the
      // timer; `ISyncManager.triggerPull(name)` remains available.
      {
        ...((meta.options ?? {}) as Record<string, unknown>),
        pollBehavior: PollBehavior.Manual,
      },
      // A stable id, so each re-add lands on the same server-side remote
      // instead of leaking a new one per session (channel-ids.ts).
      await channelIds().idFor(driveId, signedInAddress()),
    );
    console.info(
      `[RemoteFirst] Sync neutralised for drive ${driveId.slice(0, 8)} — ` +
        `replication skipped, reads and writes go to the Switchboard.`,
    );
  }
  for (const { meta } of own) {
    if (meta.name !== name) await sync.remove(meta.name);
  }
  return name;
}

async function adopt(driveId: string, remote: Remote) {
  const meta = remote.meta;
  if (!meta) return;
  // A vault this page has taken over already is not asked about again.
  if (!adoptedClients.has(driveId)) {
    const info = await readDriveInfo(driveId);
    if (!info) unseen.add(driveId);
    if (!info || !isVaultDriveInfo(info)) return;
  }

  // Install the GraphQL-backed client and cache first, so anything that reads
  // a document from this point on is served from the Switchboard rather than
  // from a replica that may never arrive.
  const handle = enableRemoteFirst({
    endpoint: resolveReactorEndpoint(),
    driveId,
  });
  adoptedClients.set(driveId, handle.remoteClient);

  const name = await quietDrive(driveId);
  if (!name) return; // removed meanwhile
  const filter = meta.filter;

  // Remember the registration, so a boot that drops this remote — a tokenless
  // `channel.init()` at startup, see remote-memory.ts — can put it back once a
  // session exists, without a refresh and without the user re-adding it.
  remoteMemory().remember({
    driveId,
    name,
    branch: filter.branch || "main",
    scope: filter.scope ?? [],
    channelConfig: meta.channelConfig,
    options: (meta.options ?? undefined) as Record<string, unknown> | undefined,
  });

  // Hydration must run on EVERY boot, warm or cold — this is the fix for
  // the disappearing-drive bug. Nothing about a remote-first drive is
  // persisted locally: `addRemoteDrive` registers only a sync channel (the
  // drive document normally materialises via replication, which we
  // neutralise above before the first envelope lands), and the snapshot
  // written by `hydrateDriveSnapshot` lives in in-memory `ph.drives` state
  // that dies with the tab. The sync manager persists remote registrations
  // and recreates them at startup, so on a warm start the channel is quiet
  // already — and an early return then, as this code originally did, skips
  // the ONLY code path that can put the drive back on screen. Connect then
  // boots to an empty sidebar until the user clears site data and re-adds
  // the drive. `useRemoteFirst` takes over freshness once the editor mounts.
  await hydrateDriveSnapshot(driveId, handle.remoteClient);
  void openDroppedDocument(driveId).catch(() => {});
  if (refreshed.has(driveId)) return;
  refreshed.add(driveId);
  const hydrateTimer = setInterval(() => {
    if (!stillRegistered(driveId)) {
      clearInterval(hydrateTimer);
      refreshed.delete(driveId);
      lastHydratedAt.delete(driveId);
      return;
    }
    if (document.visibilityState !== "visible") return;
    // Stand down once the editor is mounted: `useRemoteFirst` installs its
    // own hydrator with a tighter cadence, a change-feed subscription and
    // MutateDocument handling. Running both meant two independent full
    // drive reads of the same document. (This timer cannot simply be
    // cleared — the editor unmounts on hot-updates and drive switches, and
    // this is the only refresh before it mounts again.)
    if (hasVaultHydrator()) return;
    // The first hydration above is unconditional — nothing about a
    // remote-first drive is persisted locally, so the snapshot must exist.
    // Only the refresh is skippable.
    void driveChangedSince(driveId)
      .then((changed) =>
        changed
          ? hydrateDriveSnapshot(driveId, handle.remoteClient)
          : undefined,
      )
      .catch(() => {});
  }, HYDRATE_MS);
  // NOTE: no `unref()` here. `Timeout.unref` is a Node API; in the browser
  // `setInterval` returns a number and the call was silently a no-op, which
  // read as if the timer had been made harmless when it had not.
}

/**
 * Put the server's view of the drive into `window.ph.drives`.
 *
 * Connect's node machinery resolves against that snapshot, not against the
 * local replica, so this is what makes a never-replicated drive renderable.
 * `header.meta` is merged rather than replaced: the GraphQL read transform
 * drops it, and `meta.preferredEditor` is how Connect routes a drive to its
 * app — overwriting it flips the UI to the generic explorer.
 */
/**
 * Last modified stamp hydrated per drive, so unchanged drives can be skipped
 * without pulling their whole ~300 kB node list (and multiple adopted vault
 * drives do not overwrite each other's stamp).
 */
const lastHydratedAt = new Map<string, string>();

/**
 * Cheap check: has the drive changed since we last hydrated?
 *
 * `lastModifiedAtUtcIso` is a scalar on the drive document, so asking for it
 * alone costs a few hundred bytes against ~300 kB for the full state. Any
 * failure returns true — a freshness probe must never be the reason the
 * snapshot goes stale.
 */
async function driveChangedSince(driveId: string): Promise<boolean> {
  try {
    const res = await fetch(`${resolveReactorEndpoint()}/r`, {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({
        query:
          "query F($id:String!){ document(idOrSlug:$id){ document { lastModifiedAtUtcIso } } }",
        variables: { id: driveId },
      }),
    });
    if (!res.ok) return true;
    const json = (await res.json()) as {
      data?: { document?: { document?: { lastModifiedAtUtcIso?: string } } };
    };
    const stamp = json.data?.document?.document?.lastModifiedAtUtcIso;
    if (!stamp) return true;
    if (stamp === lastHydratedAt.get(driveId)) return false;
    lastHydratedAt.set(driveId, stamp);
    return true;
  } catch {
    return true;
  }
}

/** The last snapshot of each adopted drive, to put back when Connect drops it. */
const kept = new Map<string, DriveLike>();
let keeping = false;
let restoring = false;

/** Does the sync manager still hold a remote for this drive? False once the user removes the drive. */
function stillRegistered(driveId: string): boolean {
  try {
    return (
      syncManager()
        ?.list()
        .some((r) => r.meta?.collectionId?.driveId === driveId) ?? false
    );
  } catch {
    return false;
  }
}

/**
 * Put back an adopted drive that Connect has just dropped from its list.
 *
 * Connect brings its list in line with the drives its reactor holds whenever a
 * drive is created or deleted (reactor-browser's `refreshDriveMembership`: "a
 * drive no longer listed is dropped"). A remote-first vault is never in the
 * local replica, so that refresh removes it: another drive arriving (the
 * default drives after a first sign-in, a drive a colleague shares) left the
 * vault's link on "Loading editor" or "not found" until a reload. The drive
 * is kept for as long as its sync remote is registered, so removing the drive
 * in Connect still removes it.
 */
function restoreDroppedDrives(): void {
  if (restoring) return;
  const current = currentDrives();
  const dropped: DriveLike[] = [];
  for (const [driveId, snapshot] of kept) {
    const listed = current.find((d) => d.header.id === driveId);
    if (listed) kept.set(driveId, listed); // the editor's hydrator may have refreshed it
    else if (stillRegistered(driveId)) dropped.push(snapshot);
    else kept.delete(driveId);
  }
  if (dropped.length === 0) return;
  restoring = true;
  try {
    setDrives([...current, ...dropped] as never);
  } finally {
    restoring = false;
  }
  driveListed();
}

function keepListed(drive: DriveLike): void {
  kept.set(drive.header.id, drive);
  if (keeping) return;
  const store = getPHStore();
  if (!store) return;
  keeping = true;
  subscribePHStore(store, restoreDroppedDrives, "drives");
}

async function hydrateDriveSnapshot(
  driveId: string,
  client: { get: (id: string) => Promise<unknown> },
): Promise<void> {
  const serverDrive = (await client.get(driveId)) as {
    header: {
      id: string;
      lastModifiedAtUtcIso?: string;
      meta?: Record<string, unknown>;
    };
  };
  if (typeof serverDrive.header?.lastModifiedAtUtcIso === "string") {
    lastHydratedAt.set(driveId, serverDrive.header.lastModifiedAtUtcIso);
  }
  const current = currentDrives();
  const prior = current.find((d) => d.header.id === driveId);
  const merged = {
    ...serverDrive,
    header: {
      ...serverDrive.header,
      meta: {
        preferredEditor: VAULT_APP_ID,
        ...prior?.header?.meta,
        ...serverDrive.header.meta,
      },
    },
  };
  const next = prior
    ? current.map((d) => (d.header.id === driveId ? merged : d))
    : [...current, merged];
  setDrives(next as never);
  keepListed(merged as unknown as DriveLike);
  // Keep the drive's presentation (nodes stripped) so it can still be shown
  // as a tile on a later boot that cannot read it — see drive-stub.ts.
  remoteMemory().rememberPresentation(
    driveId,
    presentationOf(merged as unknown as DriveLike),
  );
  console.info(
    `[RemoteFirst] Drive snapshot hydrated from the Switchboard for ${driveId.slice(0, 8)}.`,
  );
  driveListed();
}

/** Connect's in-memory drive list, as the vault app and the tiles read it. */
function currentDrives(): DriveLike[] {
  return (
    (globalThis as unknown as { ph?: { drives?: DriveLike[] } }).ph?.drives ??
    []
  );
}

/**
 * Put a locked tile for `drive` into Connect's list, once. Idempotent by id, so
 * the sweep may call it on every tick; and a real hydration later REPLACES the
 * entry by the same id, so the stub never outlives the drive being readable.
 */
function showStub(drive: DriveLike): void {
  const current = currentDrives();
  if (hasDrive(current, drive.header.id)) return;
  setDrives([...current, drive] as never);
  driveListed();
  if (!stubbed.has(drive.header.id)) {
    stubbed.add(drive.header.id);
    console.info(
      `[RemoteFirst] Drive ${drive.header.id.slice(0, 8)} is shown as a locked tile; opening it explains how to get access.`,
    );
  }
}

/** Locked tiles for every remembered drive this session cannot read. */
function showStubsFor(remotes: RememberedRemote[]): void {
  for (const r of remotes) {
    if (r.presentation) showStub(stubFromPresentation(r.presentation));
  }
}

/**
 * `GET /d/<id>` — the Switchboard's drive-info route, which it serves without
 * a session (it is what lets `addRemoteDrive` get far enough to show its own
 * sign-in modal). Null when it will not answer; nothing depends on it.
 */
async function fetchDriveInfo(url: string): Promise<DriveInfo | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<DriveInfo>;
    return typeof json.id === "string" ? (json as DriveInfo) : null;
  } catch {
    return null;
  }
}

/**
 * A locked tile for a share link opened on a browser that has never had a
 * session — the one case with no remembered presentation to show. Only for a
 * drive that asks for the vault app: the stub routes a click there, and
 * another app would meet an empty tree it does not expect.
 */
async function showShareLinkStub(url: string): Promise<void> {
  if (shareLinkStubbed) return;
  shareLinkStubbed = true;
  const info = await fetchDriveInfo(url);
  if (!info || !isVaultDriveInfo(info)) return;
  showStub(stubFromDriveInfo(info, new Date().toISOString()));
}

type ReadVerdict = "readable" | "refused" | "unreachable";

/**
 * Can the current session read this drive? Asked BEFORE re-adding a dropped
 * remote, because `sync.add` removes the persisted record when its init fails:
 * re-adding blind would turn "hidden until refresh" into "gone until re-added
 * by link" for someone who has signed in but not yet been granted.
 */
async function probeDriveReadable(driveId: string): Promise<ReadVerdict> {
  try {
    const res = await fetch(`${resolveReactorEndpoint()}/r`, {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({
        query:
          "query P($id:String!){ document(idOrSlug:$id){ document { id } } }",
        variables: { id: driveId },
      }),
    });
    if (res.status === 401 || res.status === 403) return "refused";
    if (!res.ok) return "unreachable";
    const json = (await res.json()) as {
      data?: { document?: { document?: { id?: string } | null } | null };
      errors?: { extensions?: { code?: string } }[];
    };
    const code = json.errors?.[0]?.extensions?.code;
    if (code === "FORBIDDEN" || code === "UNAUTHENTICATED") return "refused";
    return json.data?.document?.document?.id ? "readable" : "unreachable";
  } catch {
    return "unreachable";
  }
}

/**
 * Put back what a tokenless boot dropped, now that a session exists.
 *
 * Runs from the sweep once the sync manager has had a moment to finish its own
 * startup. Both jobs wait for a bearer: without one the requests would fail
 * exactly as the boot-time ones did — and `sync.add`'s failure path deletes
 * the persisted record, which is worse than leaving the drive hidden.
 */
async function recover(sync: SyncManager): Promise<void> {
  if (recovering) return;
  recovering = true;
  try {
    const token = await getBearerToken();
    const mem = remoteMemory();

    if (!token) {
      // Signed out: nothing can be read, but the vault can still be SHOWN.
      // Opening the tile mounts the vault app, whose AuthGate offers sign-in.
      // Both are idempotent, so the sweep may repeat this every tick.
      const listedNow: string[] = [];
      for (const r of sync.list()) {
        const id = r.meta?.collectionId?.driveId;
        if (id) listedNow.push(id);
      }
      showStubsFor(mem.missing(listedNow));
      const pending = mem.pendingDriveUrl();
      if (pending) await showShareLinkStub(pending);
      return;
    }

    // 1. A share link whose `addRemoteDrive` ran before the session existed.
    const url = mem.pendingDriveUrl();
    if (url && !shareLinkReplayed) {
      shareLinkReplayed = true;
      try {
        const { addRemoteDrive } =
          await import("@powerhousedao/reactor-browser");
        await addRemoteDrive(url);
        mem.clearDriveUrl();
        console.info(
          `[RemoteFirst] Added the shared drive from ${url} after sign-in.`,
        );
      } catch (error) {
        // Signed in but not granted: Connect has shown its own "access
        // required" modal. Do not replay on every boot after that.
        mem.clearDriveUrl();
        console.warn(
          "[RemoteFirst] Could not add the shared drive after sign-in:",
          error,
        );
      }
    }

    // 2. Remembered drives the manager dropped at its startup.
    const listed: string[] = [];
    for (const r of sync.list()) {
      const id = r.meta?.collectionId?.driveId;
      if (id) listed.push(id);
    }
    for (const r of mem.missing(listed)) {
      if (claimed.has(r.driveId) || refused.has(r.driveId)) continue;
      const backoff = unreachableBackoff.get(r.driveId);
      if (backoff && Date.now() < backoff.until) continue;
      claimed.add(r.driveId);
      try {
        const verdict = await probeDriveReadable(r.driveId);
        if (verdict === "refused") {
          unreachableBackoff.delete(r.driveId);
          // Signed in, not granted. Show the tile anyway: opening it lands on
          // AuthGate's "not yet granted" screen with the address to hand an
          // administrator — far better than the drive silently not existing.
          refused.add(r.driveId);
          if (r.presentation) showStub(stubFromPresentation(r.presentation));
          console.info(
            `[RemoteFirst] Drive ${r.driveId.slice(0, 8)} is not readable by this account.`,
          );
          continue;
        }
        if (verdict === "unreachable") {
          claimed.delete(r.driveId);
          const nextDelay = backoff
            ? Math.min(UNREACHABLE_BACKOFF_MAX_MS, backoff.delayMs * 2)
            : UNREACHABLE_BACKOFF_MIN_MS;
          unreachableBackoff.set(r.driveId, {
            until: Date.now() + nextDelay,
            delayMs: nextDelay,
          });
          continue;
        }
        unreachableBackoff.delete(r.driveId);
        // Same name as the dropped record, so the persisted entry is
        // overwritten rather than joined by a duplicate channel.
        const { DriveCollectionId } =
          await import("@powerhousedao/reactor-browser");
        await sync.add(
          r.name,
          DriveCollectionId.forDrive(r.driveId, r.branch),
          r.channelConfig,
          { documentId: [SYNC_NOTHING], scope: r.scope, branch: r.branch },
          { ...(r.options ?? {}), pollBehavior: PollBehavior.Manual },
          // Same server remote as before the drop — see channel-ids.ts.
          await channelIds().idFor(r.driveId, signedInAddress()),
        );
        const remote = sync.list().find((x) => x.meta?.name === r.name);
        if (!remote) throw new Error("the re-added remote is not listed");
        console.info(
          `[RemoteFirst] Drive ${r.driveId.slice(0, 8)} was dropped at boot (no session yet); re-registered now that one exists.`,
        );
        await adopt(r.driveId, remote);
      } catch (error) {
        claimed.delete(r.driveId);
        console.warn(
          `[RemoteFirst] Could not restore drive ${r.driveId.slice(0, 8)}:`,
          error,
        );
      }
    }
  } finally {
    recovering = false;
  }
}

/**
 * Re-read every drive this page holds a client for, so a new Renown session's
 * permissions and content are what Connect shows.
 *
 * The sweep is bounded to MAX_WAIT_MS, and a logout/login does not reload the
 * page — so without this the home screen keeps the previous session's snapshot
 * until the editor mounts or the user reloads. Runs on `ph:renownUpdated`,
 * coalesced, and only when a bearer exists.
 */
async function recoverSession(): Promise<void> {
  const token = await getBearerToken();
  if (!token) return;
  const sync = syncManager();
  if (!sync) return;

  // A new identity: the previous user's refusals say nothing about this one.
  refused.clear();
  unreachableBackoff.clear();
  for (const driveId of unseen) claimed.delete(driveId);
  unseen.clear();
  retryAt.clear();
  lookAgain();

  const remembered = remoteMemory().recall();
  if (remembered.length === 0 && adoptedClients.size === 0) return;

  showDriveLoading();
  try {
    // Put back anything the manager dropped for want of a session, then
    // re-read the drives this page already holds a client for.
    await recover(sync);
    for (const [driveId, client] of adoptedClients) {
      try {
        if ((await probeDriveReadable(driveId)) !== "readable") continue;
        await hydrateDriveSnapshot(driveId, client);
      } catch (error) {
        console.warn(
          `[RemoteFirst] Could not refresh drive ${driveId.slice(0, 8)} after a session change:`,
          error,
        );
      }
    }
  } finally {
    hideDriveLoading();
  }
}

let sessionRecoveryTimer: ReturnType<typeof setTimeout> | null = null;

/** Coalesce the burst of Renown updates a login emits into one recovery. */
function scheduleSessionRecovery(): void {
  if (sessionRecoveryTimer) clearTimeout(sessionRecoveryTimer);
  sessionRecoveryTimer = setTimeout(() => {
    sessionRecoveryTimer = null;
    void recoverSession().catch(() => {});
  }, SESSION_RECOVERY_DEBOUNCE_MS);
}

/**
 * A declared desktop host has no sync manager and owns the client itself; so
 * does Connect's remote client mode, which has no replica to keep empty.
 */
function hostOwnsClient(): boolean {
  return isDesktopHost() || isBrowserHost() || connectRunsRemoteClient();
}

function sweep(startedAt: number, timer: ReturnType<typeof setInterval>): void {
  if (hostOwnsClient()) {
    clearInterval(timer);
    return;
  }
  // The start is a bounded job. What comes after it (a drive listed late, a
  // second channel, a server that was away, a page that slept) is rare, and a
  // look in memory now and then is enough for it.
  if (Date.now() - startedAt > MAX_WAIT_MS) {
    clearInterval(timer);
    setInterval(lookAgain, LATE_LOOK_MS);
    lookAgain();
    return;
  }
  const sync = syncManager();
  if (!sync) return;
  // Once the manager has had time to finish its own startup, put back
  // anything it dropped for want of a session.
  syncSeenAt ??= Date.now();
  if (Date.now() - syncSeenAt >= RECOVERY_GRACE_MS) void recover(sync);
  adoptListed(sync, false);
}

/** One look for plain channels, while the page is seen. */
function lookAgain(): void {
  if (document.visibilityState !== "visible" || hostOwnsClient()) return;
  const sync = syncManager();
  if (sync) adoptListed(sync, true);
}

function adoptListed(sync: SyncManager, onlyPlain: boolean): void {
  let remotes: Remote[];
  try {
    remotes = sync.list();
  } catch {
    return; // manager present but not ready; try again next tick
  }
  for (const remote of remotes) {
    const driveId = remote?.meta?.collectionId?.driveId;
    if (!remote.meta || !driveId || quieting.has(driveId)) continue;
    const plain = !deliversNothing(remote.meta.filter);
    const vault = adoptedClients.has(driveId);
    // Done with, unless a vault has got a plain channel since.
    if (claimed.has(driveId) && !(vault && plain)) continue;
    // A vault that isn't claimed was left half done: it isn't shown yet.
    if (onlyPlain && !plain && !vault) continue;
    if ((retryAt.get(driveId) ?? 0) > Date.now()) continue;
    // Not claimed: sync may still bring a switch to the vault app.
    if (listedWithOtherApp(driveId, remote)) continue;
    // Claim before awaiting so a slow header lookup cannot be started twice.
    claimed.add(driveId);
    void adopt(driveId, remote)
      .then(() => {
        failures.delete(driveId);
        retryAt.delete(driveId);
      })
      .catch((error) => {
        claimed.delete(driveId);
        const n = (failures.get(driveId) ?? 0) + 1;
        failures.set(driveId, n);
        retryAt.set(
          driveId,
          Date.now() + Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** (n - 1)),
        );
        if (n !== WARN_AFTER) return;
        console.warn(
          `[RemoteFirst] Could not neutralise drive ${driveId.slice(0, 8)} after ${n} tries; it goes on trying:`,
          error,
        );
      });
  }
}

/** Waits before each look at a drive link Connect could not open: about 25 s in all. */
const ROUTE_RETRY_DELAYS_MS = [250, 750, 1_500, 2_500, 4_000, 6_000, 10_000];
/** How long Connect's route loader is asked to wait for a drive this browser knows. */
const ROUTE_HOLD_MS = 15_000;
/** A link is reopened at most this often per page, so a loader that keeps refusing cannot loop. */
const MAX_REOPENS = 3;
/** Waits before each look whether Connect dropped the document of a link: 4 s in all. */
const DROPPED_LOOKS_MS = [0, 250, 750, 1_000, 2_000];
let routeRetry = 0;
let reopens = 0;
let reopening = false;
let linkLookedUp = false;

type RouteView = {
  ph?: {
    selectedDriveId?: string;
    reactorClient?: { get(id: string): Promise<unknown> };
  };
  location?: { pathname?: string; search?: string; hash?: string };
};

/** The drive slug in the address bar while Connect has no drive open for it. */
function unopenedDriveSlug(): string | undefined {
  const view = window as unknown as RouteView;
  if (view.ph?.selectedDriveId) return undefined;
  return extractDriveSlugFromPath(view.location?.pathname ?? "") || undefined;
}

/** The id of the drive a slug names, among `drives`: Connect's own matching. */
function idOf(driveSlug: string, drives: DriveLike[]): string | undefined {
  return findDriveBySlug(drives as never, driveSlug)?.header.id;
}

function listedDrive(driveSlug: string): DriveLike | undefined {
  const drives: DriveLike[] = currentDrives();
  return drives.find((d) => d.header.id === idOf(driveSlug, drives));
}

/**
 * The id of a vault drive on the Switchboard, for a link to a drive this
 * browser has never added. Null when it is not there, not a vault, or not
 * readable by this session.
 */
async function lookUpVaultDrive(ref: string): Promise<string | null> {
  const info = await readDriveInfo(ref).catch(() => null);
  return info && isVaultDriveInfo(info) ? info.id : null;
}

/**
 * Under the replicating client, a link to a vault this browser has never added
 * (a colleague's link, or site data that was cleared). Connect only knows the
 * drives in its own list, so ask the Switchboard once, and add the drive when
 * it is a vault this session can read. The sweep then adopts it like any other.
 */
async function addDriveFromLink(driveSlug: string): Promise<void> {
  if (linkLookedUp || connectRunsRemoteClient()) return;
  if (!(await getBearerToken())) return;
  const remembered = remoteMemory()
    .recall()
    .flatMap((r) => (r.presentation ? [r.presentation] : []));
  if (idOf(driveSlug, remembered)) return; // recover() restores it
  if (remoteMemory().pendingDriveUrl()) return; // so does the share link
  linkLookedUp = true;
  try {
    const driveId = await lookUpVaultDrive(
      extractDriveIdFromSlug(driveSlug) ?? driveSlug,
    );
    if (!driveId) return;
    const url = driveAddress(driveId);
    const { addRemoteDrive } = await import("@powerhousedao/reactor-browser");
    await addRemoteDrive(url);
    console.info(
      `[RemoteFirst] Added the vault at ${url}: the link named a drive this browser did not have.`,
    );
  } catch (error) {
    console.warn(
      "[RemoteFirst] Could not add the drive the link names:",
      error,
    );
  }
}

/** The whole address after the origin. */
function addressInBar(): string {
  const { pathname = "", search = "", hash = "" } = window.location ?? {};
  return `${pathname}${search}${hash}`;
}

/**
 * Have Connect open `address`, in place. Its router reads an address again
 * whenever one is written, so nothing gets lost on the way: the navigation's
 * own `open` builds a new one, without the `#` part. A host without a router
 * follows the path when it is told to.
 */
function openAddress(address: string): void {
  window.history.replaceState(window.history.state, "", address);
  if (!getPHStore()?.navigation) syncSelectionFromPath();
}

/** The document this page was loaded on, until its vault has been taken over. */
let asked: { driveSlug: string; address: string; entries: number } | null =
  null;

function noteAskedDocument(): void {
  const pathname = window.location?.pathname ?? "";
  const driveSlug = extractDriveSlugFromPath(pathname);
  if (!driveSlug || !extractNodeSlugFromPath(pathname)) return;
  asked = {
    driveSlug,
    address: addressInBar(),
    entries: window.history.length,
  };
}

/**
 * Open the document of the link again when Connect has dropped it.
 *
 * A browser may hold an old copy of the vault: what was replicated before
 * `adopt` stopped it. Connect finds the drive in that copy at once, looks for
 * the document there and, when it is newer than the copy, goes to the start
 * page of the vault. From `adopt` on the documents come from the Switchboard,
 * so the link is opened once more then. Not if the reader has gone on
 * somewhere meanwhile, and only once: a document that is really gone stays so.
 */
async function openDroppedDocument(driveId: string): Promise<void> {
  const page = asked;
  if (!page || idOf(page.driveSlug, currentDrives()) !== driveId) return;
  asked = null;
  for (const wait of DROPPED_LOOKS_MS) {
    await new Promise((resolve) => setTimeout(resolve, wait));
    const pathname = window.location.pathname;
    if (window.history.length !== page.entries) return;
    if (idOf(extractDriveSlugFromPath(pathname), currentDrives()) !== driveId) {
      return;
    }
    if (extractNodeSlugFromPath(pathname)) continue;
    openAddress(page.address);
    return;
  }
}

/**
 * A page loaded straight on a drive link: the return from OpenRouter's
 * sign-in, a reload, a bookmark. Connect's route loader looks for the drive
 * once (reactor-browser's `resolveDriveRoute`): in its list, then with one
 * read. Both come up empty when the Renown session is restored after that:
 *
 *  - under the remote client the read is anonymous, and a protected drive
 *    answers as if it did not exist;
 *  - under the replicating client the sync manager dropped the drive's remote
 *    at its tokenless start, and `recover` puts it back seconds later.
 *
 * Connect then shows "Drive … not found" for good: nothing asks again when
 * the drive turns up. So this does. Once the drive is listed (or can be
 * read), Connect is made to read the address a second time. It does so for
 * the drives of every app, so nothing in the address may change: the query
 * (OpenRouter's `?code` among it) and what follows the `#`, where Atelier,
 * Power BD and Issueyard keep the page. True when there is nothing left to do:
 * the link is open, there is no link, or it was reopened MAX_REOPENS times.
 */
async function reopenUnresolvedDrive(): Promise<boolean> {
  if (reopening) return false;
  reopening = true;
  try {
    const driveSlug = unopenedDriveSlug();
    if (!driveSlug || reopens >= MAX_REOPENS) return true;
    const view = window as unknown as RouteView;
    let drive = listedDrive(driveSlug);
    // Only the remote client is asked directly. Under the replicating client
    // the drive is listed by `hydrateDriveSnapshot` (or as a locked tile), and
    // a link reopened on a drive read any earlier, without the header that
    // hydration merges in, stays on "Loading editor".
    if (!drive && connectRunsRemoteClient()) {
      try {
        const found = (await view.ph?.reactorClient?.get(
          extractDriveIdFromSlug(driveSlug) ?? driveSlug,
        )) as DriveLike | undefined;
        if (found?.header.id) drive = found;
      } catch {
        // Not readable yet: no session, no access, or not replicated.
      }
    }
    if (!drive) {
      await addDriveFromLink(driveSlug);
      return false;
    }
    if (unopenedDriveSlug() !== driveSlug) return true;
    // Connect listed its drives before the session too; without the drive in
    // its list the route resolves and the app waits on "Loading editor".
    if (!hasDrive(currentDrives(), drive.header.id)) {
      setDrives([...currentDrives(), drive] as never);
    }
    reopens += 1;
    openAddress(addressInBar());
    console.info(
      `[RemoteFirst] Reopened /d/${driveSlug}: the drive was asked for before it could be read.`,
    );
    // Not done until Connect has the drive open: the next look confirms it.
    return false;
  } finally {
    reopening = false;
  }
}

/** A drive has just been listed: open the link that was waiting for it. */
function driveListed(): void {
  if (!started || typeof window === "undefined") return;
  void reopenUnresolvedDrive().catch(() => false);
}

let listRefresh: ReturnType<typeof setTimeout> | null = null;

/**
 * Under the remote client, Connect lists its drives once, at load. When the
 * Renown session is restored after that, the list was read anonymously and a
 * protected vault is missing from the home page until a reload. Read the
 * membership again once a bearer exists. (The replicating client lists what
 * its replica holds; `recover` and `restoreDroppedDrives` cover it.)
 */
function refreshDriveListOnSignIn(): void {
  if (!connectRunsRemoteClient()) return;
  if (listRefresh) clearTimeout(listRefresh);
  listRefresh = setTimeout(() => {
    listRefresh = null;
    void (async () => {
      if (!(await getBearerToken())) return;
      const client = (window as unknown as { ph?: { reactorClient?: unknown } })
        .ph?.reactorClient;
      if (!client) return;
      const { refreshDriveMembership } =
        await import("@powerhousedao/reactor-browser");
      await refreshDriveMembership(client as never);
      driveListed();
    })().catch(() => {});
  }, SESSION_RECOVERY_DEBOUNCE_MS);
}

/** Looks a few times, further apart each time; a sign-in starts it over. */
function scheduleRouteRetry(): void {
  const run = ++routeRetry;
  const step = (attempt: number) => {
    if (run !== routeRetry || attempt >= ROUTE_RETRY_DELAYS_MS.length) return;
    setTimeout(() => {
      if (run !== routeRetry) return;
      void reopenUnresolvedDrive()
        .catch(() => false)
        .then((done) => {
          if (!done) step(attempt + 1);
        });
    }, ROUTE_RETRY_DELAYS_MS[attempt]);
  };
  step(0);
}

/**
 * Ask Connect's route loader to wait for a drive this browser is about to
 * list again, so a reload shows the vault and not "not found" first. The
 * loader waits while a drive is being added (`trackDriveArrival`); a vault
 * that `recover` restores is exactly that, but Connect cannot know it. Ends
 * when the drive is listed or after ROUTE_HOLD_MS, whichever is first.
 * `reopenUnresolvedDrive` covers a loader that had already answered.
 */
function holdRouteForKnownDrive(): void {
  if (connectRunsRemoteClient()) return;
  const driveSlug = unopenedDriveSlug();
  if (!driveSlug || listedDrive(driveSlug)) return;
  const mem = remoteMemory();
  const remembered = mem
    .recall()
    .flatMap((r) => (r.presentation ? [r.presentation] : []));
  if (!idOf(driveSlug, remembered) && !mem.pendingDriveUrl()) return;
  const startedAt = Date.now();
  void trackDriveArrival(
    new Promise<void>((resolve) => {
      const timer = setInterval(() => {
        if (!listedDrive(driveSlug) && Date.now() - startedAt < ROUTE_HOLD_MS) {
          return;
        }
        clearInterval(timer);
        resolve();
      }, 100);
    }),
  );
}

/**
 * Begin watching for vault drives and neutralising their sync channels.
 * Safe to call more than once; only the first call does anything.
 */
export function startRemoteFirstBoot(): void {
  if (started) return;
  if (typeof window === "undefined") return;
  if (isDesktopHost() || isBrowserHost()) return;
  started = true;
  // A logout/login does not reload the page, and the sweep below is bounded to
  // MAX_WAIT_MS; this re-reads the drives when the session changes, however
  // long the page has been open.
  if (typeof window.addEventListener === "function") {
    window.addEventListener("ph:renownUpdated", scheduleSessionRecovery);
    window.addEventListener("ph:renownUpdated", scheduleRouteRetry);
    window.addEventListener("ph:renownUpdated", refreshDriveListOnSignIn);
    window.addEventListener("visibilitychange", lookAgain);
  }
  // A share link's `driveUrl` survives the Renown redirect since 6.2.3-dev.4
  // (the return URL keeps the query string), but the `addRemoteDrive` Connect
  // fires for it at boot can still run before the session is restored; the
  // sync manager then keeps the storage record yet drops the in-memory remote
  // and never re-inits it (upstream's fix was deliberately limited to the
  // record). Keep the URL so `recover` can add the drive once a bearer exists.
  // `location` is read defensively: the boot tests stub `window` with only
  // the `ph` slot, and a share link is an optional input, not a precondition.
  const driveUrl = driveUrlFromSearch(
    (window as { location?: { search?: string } }).location?.search ?? "",
  );
  if (driveUrl) remoteMemory().stashDriveUrl(driveUrl);
  // Capture any `#...` fragment before Connect's canonical redirect or Renown's
  // `?user=` cleanup drops it.
  captureLocationHash();
  noteAskedDocument();
  if (typeof window.setTimeout === "function") {
    holdRouteForKnownDrive();
    scheduleRouteRetry();
  }
  const startedAt = Date.now();
  const timer = setInterval(() => sweep(startedAt, timer), POLL_MS);
  // Also sweep immediately: on a warm reload the sync manager already exists.
  sweep(startedAt, timer);
}
