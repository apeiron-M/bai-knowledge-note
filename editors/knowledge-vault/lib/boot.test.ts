/**
 * Regression tests for the package-load remote-first bootstrap.
 *
 * The bug these exist for: `addRemoteDrive` never writes a local drive
 * document (the document normally arrives via replication), and boot.ts
 * neutralises the sync channel before the first envelope lands — so the
 * ONLY thing that ever makes the drive visible is `hydrateDriveSnapshot`
 * writing the in-memory `ph.drives` snapshot. The sync manager persists
 * remote registrations and recreates them at startup ("recreates all
 * remotes from storage" — ISyncManager.startup), which means on every
 * warm start `adopt()` sees an already-neutralised channel. Returning
 * early from that branch — as the code originally did — skips hydration
 * and the drive vanishes from Connect until the user clears site data
 * and re-adds it.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const DRIVE_ID = "c5893e1b-0000-4000-8000-000000000000";
const SENTINEL = "remote-first-sync-nothing";
const VAULT_APP = "knowledge-vault";

const enableRemoteFirstMock = vi.hoisted(() => vi.fn());
const resolveReactorEndpointMock = vi.hoisted(() =>
  vi.fn(() => "http://switchboard.test/graphql"),
);
const setDrivesMock = vi.hoisted(() => vi.fn());
const forDriveMock = vi.hoisted(() =>
  vi.fn((driveId: string, branch: string) => ({ driveId, branch })),
);

vi.mock("./remote-first.js", () => ({
  enableRemoteFirst: enableRemoteFirstMock,
}));
vi.mock("../hooks/subgraph-endpoint.js", () => ({
  resolveReactorEndpoint: resolveReactorEndpointMock,
}));
const openMock = vi.hoisted(() => vi.fn());
const refreshDriveMembershipMock = vi.hoisted(() =>
  vi.fn((_client: unknown) => Promise.resolve()),
);
const subscribePHStoreMock = vi.hoisted(() =>
  vi.fn((_store: unknown, _listener: () => void, _key?: string) => () => {}),
);
const addRemoteDriveMock = vi.hoisted(() => vi.fn(() => Promise.resolve()));
const trackDriveArrivalMock = vi.hoisted(() =>
  vi.fn((arrival: Promise<void>) => arrival),
);
type Listed = { header: { id: string; slug?: string } };
vi.mock("@powerhousedao/reactor-browser", () => ({
  setDrives: setDrivesMock,
  DriveCollectionId: { forDrive: forDriveMock },
  addRemoteDrive: addRemoteDriveMock,
  trackDriveArrival: trackDriveArrivalMock,
  syncSelectionFromPath: vi.fn(),
  getPHStore: () => (globalThis as unknown as { ph?: unknown }).ph,
  subscribePHStore: subscribePHStoreMock,
  refreshDriveMembership: refreshDriveMembershipMock,
  ambientRenownTokenProvider: () =>
    (
      globalThis as unknown as {
        ph?: { renown?: { getBearerToken?: () => Promise<string> } };
      }
    ).ph?.renown?.getBearerToken?.(),
  extractDriveSlugFromPath: (path: string) => /^\/d\/([^/]+)/.exec(path)?.[1],
  extractNodeSlugFromPath: (path: string) =>
    /^\/d\/[^/]+\/([^/]+)/.exec(path)?.[1],
  extractDriveIdFromSlug: () => undefined,
  findDriveBySlug: (drives: Listed[] | undefined, ref: string) =>
    drives?.find((d) => d.header.slug === ref || d.header.id === ref),
}));

type FakeRemote = {
  meta: {
    id?: string;
    name: string;
    collectionId: { driveId?: string };
    filter: { documentId: string[]; scope?: string[]; branch?: string };
    channelConfig: unknown;
    options: unknown;
  };
  channel?: { poller: { pause: () => void } };
};

function makeRemote(documentId: string[]): FakeRemote {
  return {
    meta: {
      name: "remote-1",
      collectionId: { driveId: DRIVE_ID },
      filter: { documentId, scope: ["global"], branch: "main" },
      channelConfig: { type: "gql" },
      options: undefined,
    },
  };
}

/** Connect's sync manager: one channel per name, kept until it is removed. */
function makeSync(...remotes: FakeRemote[]) {
  const held = new Map(remotes.map((r) => [r.meta.name, r]));
  const put = (remote: FakeRemote) => void held.set(remote.meta.name, remote);
  return {
    /** What Connect itself does, unseen by the counts below. */
    put,
    drop: (name: string) => held.delete(name),
    list: vi.fn(() => [...held.values()]),
    remove: vi.fn((...args: unknown[]) => {
      if (!held.delete(args[0] as string)) {
        return Promise.reject(new Error(`no remote ${String(args[0])}`));
      }
      return Promise.resolve();
    }),
    add: vi.fn((...args: unknown[]) => {
      const [name, collectionId, channelConfig, filter, options, id] = args as [
        string,
        { driveId: string },
        unknown,
        never,
        unknown,
        string,
      ];
      if (held.has(name)) return Promise.reject(new Error(`has ${name}`));
      put({
        meta: { id, name, collectionId, channelConfig, filter, options },
      });
      return Promise.resolve();
    }),
  };
}

/** What `GET /d/<id>` answers for a drive of this app. */
const driveInfo = (preferredEditor?: string) =>
  Response.json({ id: DRIVE_ID, slug: "my-vault", meta: { preferredEditor } });

/** Answers every request with `answer`, and returns the stand-in to count with. */
function stubServer(answer: () => Response) {
  const server = vi.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve(answer()),
  );
  vi.stubGlobal("fetch", server);
  return server;
}

function stubVaultLookup(preferredEditor?: string) {
  return stubServer(() => driveInfo(preferredEditor));
}

/** How often a drive's own address was asked for what it is. */
const driveQuestions = (server: ReturnType<typeof stubServer>) =>
  server.mock.calls.filter(([url]) => url.includes("/d/")).length;

/**
 * The real setTimeout, captured before any test installs fake timers. The
 * channel id is derived with `crypto.subtle.digest`, which completes on Node's
 * thread pool in real time — a fake-timer flush alone does not wait for it.
 */
const realSetTimeout = globalThis.setTimeout;
const realTick = (ms: number) =>
  new Promise((done) => realSetTimeout(done, ms));

/** A localStorage that outlives vi.resetModules(), as a real browser's does across reloads. */
const browserStore = new Map<string, string>();

async function bootWith(
  sync: ReturnType<typeof makeSync>,
  address: string | null = "0xabc",
  ph: Record<string, unknown> = {},
) {
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => browserStore.get(k) ?? null,
    setItem: (k: string, v: string) => void browserStore.set(k, v),
    removeItem: (k: string) => void browserStore.delete(k),
  });
  vi.stubGlobal("ph", {
    renown: { user: address ? { address } : undefined },
    reactorClientModule: {
      reactorModule: { syncModule: { syncManager: sync } },
    },
    ...ph,
  });
  const { startRemoteFirstBoot } = await import("./boot.js");
  startRemoteFirstBoot();
  // The immediate sweep kicks off adopt(); flush its promise chain, letting the
  // real-time digest inside it complete between flushes.
  for (let i = 0; i < 4; i++) {
    await vi.advanceTimersByTimeAsync(5);
    await realTick(5);
  }
}

describe("startRemoteFirstBoot / adopt", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    browserStore.clear();
    enableRemoteFirstMock.mockReturnValue({
      remoteClient: {
        get: vi.fn(() =>
          Promise.resolve({
            header: { id: DRIVE_ID, meta: { preferredEditor: VAULT_APP } },
          }),
        ),
      },
      restore: vi.fn(),
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("WARM START: hydrates the drive snapshot even when the channel is already neutralised", async () => {
    stubVaultLookup(VAULT_APP);
    const sync = makeSync(makeRemote([SENTINEL]));
    await bootWith(sync);

    // The channel is already scoped to the sentinel: it must NOT be
    // re-registered...
    expect(sync.remove).not.toHaveBeenCalled();
    expect(sync.add).not.toHaveBeenCalled();

    // ...but the drive snapshot MUST still be hydrated — nothing about
    // this drive is persisted locally, so skipping hydration here leaves
    // Connect with an empty sidebar (the disappearing-drive bug).
    expect(setDrivesMock).toHaveBeenCalled();
    const drives = setDrivesMock.mock.calls.at(-1)?.[0] as {
      header: { id: string; meta?: { preferredEditor?: string } };
    }[];
    expect(drives.map((d) => d.header.id)).toContain(DRIVE_ID);
    expect(
      drives.find((d) => d.header.id === DRIVE_ID)?.header.meta
        ?.preferredEditor,
    ).toBe(VAULT_APP);
  });

  it("WARM START: the channel stops asking again, which Connect forgets with each load", async () => {
    const remote = makeRemote([SENTINEL]);
    const pause = vi.fn();
    remote.channel = { poller: { pause } };
    stubVaultLookup(VAULT_APP);
    await bootWith(makeSync(remote));
    expect(pause).toHaveBeenCalledOnce();
  });

  it("COLD ADD: neutralises the channel under the sentinel filter, then hydrates", async () => {
    stubVaultLookup(VAULT_APP);
    const sync = makeSync(makeRemote(["*"]));
    await bootWith(sync);

    expect(sync.remove).toHaveBeenCalledWith("remote-1");
    expect(sync.add).toHaveBeenCalledTimes(1);
    const filter = sync.add.mock.calls[0]?.[3] as { documentId: string[] };
    expect(filter.documentId).toEqual([SENTINEL]);

    expect(setDrivesMock).toHaveBeenCalled();
    const drives = setDrivesMock.mock.calls.at(-1)?.[0] as {
      header: { id: string };
    }[];
    expect(drives.map((d) => d.header.id)).toContain(DRIVE_ID);
  });

  it("COLD ADD: re-adds under a stable channel id, so no new server remote leaks per session", async () => {
    stubVaultLookup(VAULT_APP);
    const sync = makeSync(makeRemote(["*"]));
    await bootWith(sync);
    const id = sync.add.mock.calls[0]?.[5];
    expect(typeof id).toBe("string");

    // A second page load in the same browser, same account: the same id.
    vi.resetModules();
    const again = makeSync(makeRemote(["*"]));
    await bootWith(again);
    expect(again.add.mock.calls[0]?.[5]).toBe(id);
  });

  it("CLEARED SITE DATA: re-adding the drive lands on the same channel id", async () => {
    stubVaultLookup(VAULT_APP);
    const sync = makeSync(makeRemote(["*"]));
    await bootWith(sync);
    const id = sync.add.mock.calls[0]?.[5];

    // The user clears app data (localStorage and all) and re-adds the drive.
    browserStore.clear();
    vi.resetModules();
    const readded = makeSync(makeRemote(["*"]));
    await bootWith(readded);
    expect(readded.add.mock.calls[0]?.[5]).toBe(id);
  });

  it("WARM START: adopts the working channel's id, so a later re-add reuses its server remote", async () => {
    stubVaultLookup(VAULT_APP);
    const scoped = makeRemote([SENTINEL]);
    scoped.meta.id = "server-remote-7";
    await bootWith(makeSync(scoped));

    vi.resetModules();
    const cold = makeSync(makeRemote(["*"]));
    await bootWith(cold);
    expect(cold.add.mock.calls[0]?.[5]).toBe("server-remote-7");
  });

  it("SIGNED OUT: passes no id, leaving sync.add's own behaviour unchanged", async () => {
    stubVaultLookup(VAULT_APP);
    const sync = makeSync(makeRemote(["*"]));
    await bootWith(sync, null);
    expect(sync.add).toHaveBeenCalledTimes(1);
    expect(sync.add.mock.calls[0]?.[5]).toBeUndefined();
  });

  it("NON-VAULT DRIVE: is left entirely alone", async () => {
    stubVaultLookup("some-other-app");
    const sync = makeSync(makeRemote(["*"]));
    await bootWith(sync);

    expect(enableRemoteFirstMock).not.toHaveBeenCalled();
    expect(sync.remove).not.toHaveBeenCalled();
    expect(sync.add).not.toHaveBeenCalled();
    expect(setDrivesMock).not.toHaveBeenCalled();
  });

  describe("which app a drive belongs to", () => {
    const listedAs = (preferredEditor?: string) => ({
      drives: [{ header: { id: DRIVE_ID, meta: { preferredEditor } } }],
    });

    it("asks nothing for a drive that is listed with another app", async () => {
      const server = stubVaultLookup("power-bd");
      const sync = makeSync(makeRemote(["*"]));
      await bootWith(sync, "0xabc", listedAs("power-bd"));
      await vi.advanceTimersByTimeAsync(10_000);
      expect(server).toHaveBeenCalledTimes(0);
      expect(enableRemoteFirstMock).not.toHaveBeenCalled();
      expect(sync.remove).not.toHaveBeenCalled();
      expect(sync.add).not.toHaveBeenCalled();
    });

    it("OLD COPY: asks the server when a neutralised channel can no longer correct the list", async () => {
      const server = stubVaultLookup(VAULT_APP);
      await bootWith(
        makeSync(makeRemote([SENTINEL])),
        "0xabc",
        listedAs("power-bd"),
      );
      await vi.advanceTimersByTimeAsync(10_000);
      expect(server).toHaveBeenCalledTimes(1);
      const drives = setDrivesMock.mock.calls.at(-1)?.[0] as ReturnType<
        typeof listedAs
      >["drives"];
      expect(drives.map((d) => d.header.meta.preferredEditor)).toEqual([
        VAULT_APP,
      ]);
    });

    it("SWITCHED ELSEWHERE: stops the replication once sync brings the change", async () => {
      const server = stubVaultLookup(VAULT_APP);
      const sync = makeSync(makeRemote(["*"]));
      await bootWith(sync, "0xabc", listedAs("power-bd"));
      await vi.advanceTimersByTimeAsync(5_000);
      expect(server).toHaveBeenCalledTimes(0);

      Object.assign(
        (globalThis as unknown as { ph: object }).ph,
        listedAs(VAULT_APP),
      );
      // Real ticks too: the channel id is hashed in real time.
      for (let i = 0; i < 4; i++) {
        await vi.advanceTimersByTimeAsync(400);
        await realTick(5);
      }
      expect(server).toHaveBeenCalledTimes(1);
      expect(sync.add).toHaveBeenCalledTimes(1);
      expect(sync.add.mock.calls[0]?.[3]).toMatchObject({
        documentId: [SENTINEL],
      });
    });

    it.each([
      ["listed as a vault", listedAs(VAULT_APP)],
      ["listed without an app", listedAs()],
      ["not listed", { drives: [] }],
    ])("asks the drive's own address once when it is %s", async (_, ph) => {
      const server = stubVaultLookup(VAULT_APP);
      await bootWith(makeSync(makeRemote([SENTINEL])), "0xabc", ph);
      await vi.advanceTimersByTimeAsync(10_000);
      expect(
        server.mock.calls.map(([url, init]) => [url, init?.method]),
      ).toEqual([[`http://switchboard.test/d/${DRIVE_ID}`, undefined]]);
      expect(enableRemoteFirstMock).toHaveBeenCalledTimes(1);
    });

    it("keeps a path prefix, encodes the id and sends the bearer", async () => {
      resolveReactorEndpointMock.mockReturnValue(
        "http://host.test/base/graphql",
      );
      try {
        const server = stubVaultLookup("power-bd");
        const remote = makeRemote(["*"]);
        remote.meta.collectionId.driveId = "a drive/1";
        await bootWith(makeSync(remote), "0xabc", {
          renown: { getBearerToken: () => Promise.resolve("token") },
        });
        const [url, init] = server.mock.calls[0];
        expect(url).toBe("http://host.test/base/d/a%20drive%2F1");
        expect(new Headers(init?.headers).get("Authorization")).toBe(
          "Bearer token",
        );
      } finally {
        resolveReactorEndpointMock.mockReturnValue(
          "http://switchboard.test/graphql",
        );
      }
    });

    it("sends no Authorization header without a session", async () => {
      const server = stubVaultLookup("power-bd");
      await bootWith(makeSync(makeRemote(["*"])), null);
      const init = server.mock.calls[0][1];
      expect(new Headers(init?.headers).has("Authorization")).toBe(false);
    });

    it("leaves a drive without an app alone", async () => {
      stubVaultLookup();
      const sync = makeSync(makeRemote(["*"]));
      await bootWith(sync);
      expect(enableRemoteFirstMock).not.toHaveBeenCalled();
      expect(sync.remove).not.toHaveBeenCalled();
    });

    it("REMOVED MEMBER: a refused vault is not hydrated, and not asked for again", async () => {
      const server = stubServer(() =>
        Response.json({ error: "Drive not found" }, { status: 404 }),
      );
      await bootWith(
        makeSync(makeRemote([SENTINEL])),
        "0xabc",
        listedAs(VAULT_APP),
      );
      await vi.advanceTimersByTimeAsync(10_000);
      expect(server).toHaveBeenCalledTimes(1);
      expect(enableRemoteFirstMock).not.toHaveBeenCalled();
      expect(setDrivesMock).not.toHaveBeenCalled();
    });

    const page = (status: number) => () =>
      new Response("<!doctype html>", { status });
    it.each<[string, () => Response]>([
      ["401", () => Response.json({ error: "no" }, { status: 401 })],
      ["403", () => Response.json({ error: "no" }, { status: 403 })],
      ["503", () => Response.json({ error: "no" }, { status: 503 })],
      ["a page instead of JSON", page(200)],
      ["a 404 page, before the drive route is there", page(404)],
      ["JSON that is not a drive", () => Response.json({})],
    ])("asks again after %s, and adopts the vault then", async (_, failure) => {
      let up = false;
      const server = stubServer(() => (up ? driveInfo(VAULT_APP) : failure()));
      await bootWith(makeSync(makeRemote([SENTINEL])));
      expect(server).toHaveBeenCalledTimes(1);
      expect(enableRemoteFirstMock).not.toHaveBeenCalled();
      up = true;
      await vi.advanceTimersByTimeAsync(2_000);
      expect(server).toHaveBeenCalledTimes(2);
      expect(enableRemoteFirstMock).toHaveBeenCalledTimes(1);
    });
  });

  it("DESKTOP HOST: does nothing — no sync listing, no Switchboard probe", async () => {
    (globalThis as Record<string, unknown>).__knowledgeVaultHost = {
      kind: "desktop",
      switchboardOrigin: "http://127.0.0.1:4201",
    };
    try {
      stubVaultLookup(VAULT_APP);
      const sync = makeSync(makeRemote([]));
      await bootWith(sync);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(sync.list).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
      expect(enableRemoteFirstMock).not.toHaveBeenCalled();
    } finally {
      delete (globalThis as Record<string, unknown>).__knowledgeVaultHost;
    }
  });

  it("BACKOFF: an unreachable Switchboard is probed with exponential delay, not every tick", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new Error("ECONNREFUSED"))),
    );
    const sync = makeSync(makeRemote([]));
    await bootWith(sync);
    // 400 ms polling would make ~25 attempts in 10 s; backoff (0, 1, 3, 7 s) makes 4.
    await vi.advanceTimersByTimeAsync(10_000);
    const attempts = (fetch as unknown as { mock: { calls: unknown[] } }).mock
      .calls.length;
    expect(attempts).toBeGreaterThanOrEqual(3);
    expect(attempts).toBeLessThanOrEqual(5);
  });

  it("LATE DESKTOP HOST: a host declared after boot stops the running sweep", async () => {
    stubVaultLookup(VAULT_APP);
    const sync = makeSync(makeRemote([]));
    await bootWith(sync);
    await vi.advanceTimersByTimeAsync(1_000);
    const before = sync.list.mock.calls.length;
    expect(before).toBeGreaterThan(0);
    (globalThis as Record<string, unknown>).__knowledgeVaultHost = {
      kind: "desktop",
      switchboardOrigin: "http://127.0.0.1:4201",
    };
    try {
      // The next tick sees the host and clears the interval before listing anything.
      await vi.advanceTimersByTimeAsync(5_000);
      expect(sync.list.mock.calls.length).toBe(before);
    } finally {
      delete (globalThis as Record<string, unknown>).__knowledgeVaultHost;
    }
  });

  describe("a drive link Connect could not open", () => {
    const SLUG = "my-vault";

    afterEach(() => {
      // clearAllMocks keeps implementations; these two must not reach the next test.
      openMock.mockReset();
      setDrivesMock.mockReset();
      subscribePHStoreMock.mockClear();
    });

    /** Connect's drive list, as `setDrives` would keep it. */
    function keepDriveList() {
      setDrivesMock.mockImplementation((drives: unknown) => {
        (globalThis as unknown as { ph: { drives?: unknown } }).ph.drives =
          drives;
      });
    }

    /** A session that can mint a bearer, as after a Renown sign-in. */
    function signIn() {
      (
        globalThis as unknown as {
          ph: { renown: { getBearerToken?: () => Promise<string> } };
        }
      ).ph.renown.getBearerToken = () => Promise.resolve("token");
    }

    /** The page's address; `openMock` hears each address that Connect is given. */
    function openedOn(pathname: string, search = "", hash = "") {
      const location = { pathname, search, hash };
      vi.stubGlobal("location", location);
      vi.stubGlobal("history", {
        state: null,
        length: 1,
        replaceState: (_state: unknown, _title: string, address: string) => {
          const url = new URL(address, "http://connect.test");
          location.pathname = url.pathname;
          location.search = url.search;
          location.hash = url.hash;
          openMock(address);
        },
      });
      return location;
    }

    /** Connect selects the drive when its route loader finds it. */
    function connectOpensTheDrive() {
      openMock.mockImplementation(() => {
        (
          globalThis as unknown as { ph: { selectedDriveId?: string } }
        ).ph.selectedDriveId = DRIVE_ID;
      });
    }

    function readsDriveWithSlug() {
      enableRemoteFirstMock.mockReturnValue({
        remoteClient: {
          get: vi.fn(() =>
            Promise.resolve({
              header: {
                id: DRIVE_ID,
                slug: SLUG,
                meta: { preferredEditor: VAULT_APP },
              },
            }),
          ),
        },
        restore: vi.fn(),
      });
    }

    it("REPLICATING: reopens the link, with its query, once the drive is listed", async () => {
      stubVaultLookup(VAULT_APP);
      keepDriveList();
      readsDriveWithSlug();
      connectOpensTheDrive();
      openedOn(`/d/${SLUG}/a-note`, "?code=abc");
      await bootWith(makeSync(makeRemote([SENTINEL])));
      await vi.advanceTimersByTimeAsync(30_000);
      expect(openMock).toHaveBeenCalledTimes(1);
      expect(openMock).toHaveBeenCalledWith(`/d/${SLUG}/a-note?code=abc`);
    });

    it("ANOTHER APP'S DRIVE: what follows the # stays in the address", async () => {
      stubVaultLookup("power-bd");
      openedOn("/d/power-bd", "", "#settings");
      connectOpensTheDrive();
      await bootWith(makeSync(makeRemote([])));
      (globalThis as unknown as { ph: { drives?: unknown } }).ph.drives = [
        { header: { id: "bd-1", slug: "power-bd" } },
      ];
      await vi.advanceTimersByTimeAsync(30_000);
      expect(openMock).toHaveBeenCalledTimes(1);
      expect(window.location.hash).toBe("#settings");
    });

    describe("a document that is newer than this browser's old copy", () => {
      /** Connect has the drive open, from the old copy. */
      async function bootOnOldCopy(startPage: boolean) {
        stubVaultLookup(VAULT_APP);
        readsDriveWithSlug();
        const location = openedOn(`/d/${SLUG}/a-new-note`);
        setDrivesMock.mockImplementation((drives: unknown) => {
          const { ph } = globalThis as unknown as {
            ph: { drives?: unknown; selectedDriveId?: string };
          };
          ph.drives = drives;
          ph.selectedDriveId = DRIVE_ID;
          if (startPage) location.pathname = `/d/${SLUG}`;
        });
        await bootWith(makeSync(makeRemote([SENTINEL])));
        await vi.advanceTimersByTimeAsync(30_000);
      }

      it("is opened again when Connect went to the start page, once", async () => {
        openMock.mockImplementation(() => {
          window.location.pathname = `/d/${SLUG}`; // really gone: dropped again
        });
        await bootOnOldCopy(true);
        expect(openMock.mock.calls).toEqual([[`/d/${SLUG}/a-new-note`]]);
      });

      it("is left alone when Connect opened it", async () => {
        await bootOnOldCopy(false);
        expect(openMock).not.toHaveBeenCalled();
      });

      it("is left alone when the reader has gone on", async () => {
        setTimeout(() => {
          (window.history as unknown as { length: number }).length = 2;
        }, 0);
        await bootOnOldCopy(true);
        expect(openMock).not.toHaveBeenCalled();
      });
    });

    it("keeps a URL hash across boot and reopen, in the address and for the vault", async () => {
      const sessionMap = new Map<string, string>();
      vi.stubGlobal("sessionStorage", {
        getItem: (k: string) => sessionMap.get(k) ?? null,
        setItem: (k: string, v: string) => void sessionMap.set(k, v),
        removeItem: (k: string) => void sessionMap.delete(k),
      });
      stubVaultLookup(VAULT_APP);
      keepDriveList();
      readsDriveWithSlug();
      connectOpensTheDrive();
      const location = openedOn(`/d/${SLUG}`, "", "#/note/note-42");
      await bootWith(makeSync(makeRemote([SENTINEL])));
      await vi.advanceTimersByTimeAsync(30_000);
      expect(openMock).toHaveBeenCalledTimes(1);
      expect(location.hash).toBe("#/note/note-42");
      const { peekPendingHash } = await import("./hash-link.js");
      expect(
        peekPendingHash({ driveId: DRIVE_ID, driveSlug: SLUG })?.hash,
      ).toBe("#/note/note-42");
    });

    it("leaves a link alone when Connect has the drive open", async () => {
      stubVaultLookup(VAULT_APP);
      keepDriveList();
      readsDriveWithSlug();
      openedOn(`/d/${SLUG}`);
      const sync = makeSync(makeRemote([SENTINEL]));
      vi.stubGlobal("window", globalThis);
      await bootWith(sync);
      (
        globalThis as unknown as { ph: { selectedDriveId?: string } }
      ).ph.selectedDriveId = DRIVE_ID;
      openMock.mockClear();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(openMock).not.toHaveBeenCalled();
    });

    it("leaves a page that is not on a drive link alone", async () => {
      stubVaultLookup(VAULT_APP);
      keepDriveList();
      readsDriveWithSlug();
      openedOn("/");
      await bootWith(makeSync(makeRemote([SENTINEL])));
      await vi.advanceTimersByTimeAsync(30_000);
      expect(openMock).not.toHaveBeenCalled();
      expect(addRemoteDriveMock).not.toHaveBeenCalled();
    });

    it("NEVER ADDED: adds a vault the link names, when the session can read it", async () => {
      const server = stubVaultLookup(VAULT_APP);
      openedOn(`/d/${SLUG}`);
      const sync = makeSync(makeRemote([SENTINEL]));
      sync.list.mockReturnValue([]);
      await bootWith(sync);
      signIn();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(addRemoteDriveMock).toHaveBeenCalledTimes(1);
      expect(addRemoteDriveMock).toHaveBeenCalledWith(
        `http://switchboard.test/d/${DRIVE_ID}`,
      );
      expect(server.mock.calls.map(([url]) => url)).toEqual([
        `http://switchboard.test/d/${SLUG}`,
      ]);
      expect(openMock).not.toHaveBeenCalled();
    });

    it.each([404, 401, 503])(
      "NEVER ADDED: adds nothing when the server answers %i",
      async (status) => {
        const server = stubServer(() =>
          Response.json({ error: "no" }, { status }),
        );
        openedOn(`/d/${SLUG}`);
        const sync = makeSync(makeRemote([SENTINEL]));
        sync.list.mockReturnValue([]);
        await bootWith(sync);
        signIn();
        await vi.advanceTimersByTimeAsync(30_000);
        expect(server).toHaveBeenCalledTimes(1);
        expect(addRemoteDriveMock).not.toHaveBeenCalled();
      },
    );

    it("NEVER ADDED: adds nothing for a drive that is not a vault", async () => {
      stubVaultLookup("some-other-app");
      openedOn(`/d/${SLUG}`);
      const sync = makeSync(makeRemote([SENTINEL]));
      sync.list.mockReturnValue([]);
      await bootWith(sync);
      signIn();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(fetch).toHaveBeenCalled();
      expect(addRemoteDriveMock).not.toHaveBeenCalled();
      expect(openMock).not.toHaveBeenCalled();
    });

    describe("when Connect refreshes its drive list", () => {
      type Store = { ph: { drives?: { header: { id: string } }[] } };
      const listed = () =>
        ((globalThis as unknown as Store).ph.drives ?? []).map(
          (d) => d.header.id,
        );

      /** Boots on the home page with the vault adopted, and returns Connect's "drives changed" listener. */
      async function adoptedVault(sync: ReturnType<typeof makeSync>) {
        stubVaultLookup(VAULT_APP);
        keepDriveList();
        readsDriveWithSlug();
        openedOn("/");
        await bootWith(sync);
        expect(listed()).toEqual([DRIVE_ID]);
        const call = subscribePHStoreMock.mock.calls.find(
          (c) => c[2] === "drives",
        );
        expect(call).toBeDefined();
        return call![1];
      }

      it("puts the vault back when the refresh dropped it", async () => {
        const drivesChanged = await adoptedVault(
          makeSync(makeRemote([SENTINEL])),
        );
        // refreshDriveMembership: only what the local replica holds.
        (globalThis as unknown as Store).ph.drives = [
          { header: { id: "another-drive" } },
        ];
        drivesChanged();
        expect(listed()).toEqual(["another-drive", DRIVE_ID]);
      });

      it("lets the vault go once its remote is removed", async () => {
        const sync = makeSync(makeRemote([SENTINEL]));
        const drivesChanged = await adoptedVault(sync);
        sync.list.mockReturnValue([]); // the user removed the drive in Connect
        (globalThis as unknown as Store).ph.drives = [];
        drivesChanged();
        expect(listed()).toEqual([]);
      });
    });

    it("gives up on a link that Connect keeps refusing", async () => {
      stubVaultLookup(VAULT_APP);
      keepDriveList();
      readsDriveWithSlug();
      openedOn(`/d/${SLUG}`);
      await bootWith(makeSync(makeRemote([SENTINEL])));
      // Seven timed looks follow the first; the link is opened three times at most.
      await vi.advanceTimersByTimeAsync(60_000);
      expect(openMock).toHaveBeenCalledTimes(3);
    });
  });

  describe("the drive list after a sign-in", () => {
    /**
     * Boots with a window that takes listeners, and returns a function that
     * fires `ph:renownUpdated` as a Renown sign-in does.
     */
    async function bootListening(ph: Record<string, unknown>) {
      const listeners: Record<string, (() => void)[]> = {};
      vi.stubGlobal("window", globalThis);
      vi.stubGlobal("addEventListener", (type: string, fn: () => void) => {
        (listeners[type] ??= []).push(fn);
      });
      vi.stubGlobal("location", { pathname: "/", search: "" });
      vi.stubGlobal("ph", ph);
      const { startRemoteFirstBoot } = await import("./boot.js");
      startRemoteFirstBoot();
      return () => {
        for (const fn of listeners["ph:renownUpdated"] ?? []) fn();
      };
    }

    /** Connect's remote client: it describes its routing and has no local reactor module. */
    const remoteClient = { describeRouting: () => ({}), get: vi.fn() };
    const signedIn = {
      user: { address: "0xabc" },
      getBearerToken: () => Promise.resolve("token"),
    };

    it("REMOTE CLIENT: reads the membership again, once for a burst of updates", async () => {
      const renownUpdated = await bootListening({
        renown: signedIn,
        reactorClient: remoteClient,
      });
      renownUpdated();
      renownUpdated();
      renownUpdated();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(refreshDriveMembershipMock).toHaveBeenCalledTimes(1);
      expect(refreshDriveMembershipMock).toHaveBeenCalledWith(remoteClient);
    });

    it("REMOTE CLIENT: reads nothing while there is no session", async () => {
      const renownUpdated = await bootListening({
        renown: { user: undefined },
        reactorClient: remoteClient,
      });
      renownUpdated();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(refreshDriveMembershipMock).not.toHaveBeenCalled();
    });

    it("REMOTE CLIENT: a refresh that fails is not thrown at the page", async () => {
      refreshDriveMembershipMock.mockRejectedValueOnce(new Error("offline"));
      const renownUpdated = await bootListening({
        renown: signedIn,
        reactorClient: remoteClient,
      });
      renownUpdated();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(refreshDriveMembershipMock).toHaveBeenCalledTimes(1);
    });

    it("REPLICATING: leaves the list to the replica, which would drop the vault", async () => {
      const sync = makeSync(makeRemote([SENTINEL]));
      sync.list.mockReturnValue([]);
      const renownUpdated = await bootListening({
        renown: signedIn,
        reactorClient: remoteClient,
        reactorClientModule: {
          reactorModule: { syncModule: { syncManager: sync } },
        },
      });
      renownUpdated();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(refreshDriveMembershipMock).not.toHaveBeenCalled();
    });
  });

  describe("a plain channel, which copies the whole drive", () => {
    /** How often a seen page looks again once its start is over. */
    const LOOK = 30_000;
    const MINUTE = 60_000;

    let listeners: Map<string, () => void>;
    let page: { visibilityState: string };

    beforeEach(() => {
      listeners = new Map();
      page = { visibilityState: "visible" };
      vi.stubGlobal("document", page);
      vi.stubGlobal(
        "addEventListener",
        (type: string, listener: () => void) => {
          const earlier = listeners.get(type);
          listeners.set(type, () => {
            earlier?.();
            listener();
          });
        },
      );
      setDrivesMock.mockImplementation((drives: unknown) => {
        phSlot().drives = drives;
      });
    });

    afterEach(() => {
      setDrivesMock.mockReset();
    });

    const phSlot = () =>
      (globalThis as unknown as { ph: Record<string, unknown> }).ph;

    const named = (name: string, documentId: string[] = []) => {
      const remote = makeRemote(documentId);
      remote.meta.name = name;
      return remote;
    };

    /** Time passes; the channel id is hashed in real time. */
    async function pass(ms: number) {
      for (const part of [ms, 5, 5, 5]) {
        await vi.advanceTimersByTimeAsync(part);
        await realTick(5);
      }
    }

    /** Whether each channel of the vault delivers nothing. */
    const quiet = (sync: ReturnType<typeof makeSync>) =>
      sync.list().map((r) => r.meta.filter.documentId[0] === SENTINEL);

    it("LISTED LATE: is replaced when the drive comes after the first two minutes", async () => {
      stubVaultLookup(VAULT_APP);
      const sync = makeSync();
      await bootWith(sync);
      await pass(5 * MINUTE);
      sync.put(named("late"));
      await pass(LOOK);
      expect(quiet(sync)).toEqual([true]);
    });

    it("ASLEEP: is replaced when the page slept through the first two minutes", async () => {
      stubVaultLookup(VAULT_APP);
      const sync = makeSync();
      await bootWith(sync);
      sync.put(named("remote-1"));
      vi.setSystemTime(Date.now() + 10 * MINUTE);
      await pass(1_000);
      expect(quiet(sync)).toEqual([true]);
    });

    it("SERVER AWAY: is replaced when the server comes back after minutes", async () => {
      let up = false;
      stubServer(() =>
        up ? driveInfo(VAULT_APP) : new Response("", { status: 503 }),
      );
      const sync = makeSync(named("remote-1"));
      await bootWith(sync);
      await pass(5 * MINUTE);
      expect(quiet(sync)).toEqual([false]);
      up = true;
      await pass(2 * LOOK);
      expect(quiet(sync)).toEqual([true]);
    });

    it.each([
      ["at once", 1_000],
      ["minutes later", 5 * MINUTE],
    ])(
      "SIGNED OUT: a drive that was refused is asked for again after a sign-in %s",
      async (_, wait) => {
        let signedIn = false;
        const server = stubServer(() =>
          signedIn
            ? driveInfo(VAULT_APP)
            : Response.json({ error: "Drive not found" }, { status: 404 }),
        );
        const sync = makeSync(named("remote-1"));
        await bootWith(sync, null);
        await pass(wait);
        expect(server).toHaveBeenCalledTimes(1);
        expect(quiet(sync)).toEqual([false]);

        signedIn = true;
        phSlot().renown = {
          user: { address: "0xabc" },
          getBearerToken: () => Promise.resolve("token"),
        };
        listeners.get("ph:renownUpdated")?.();
        await pass(1_000);
        expect(quiet(sync)).toEqual([true]);
      },
    );

    it("SECOND ONE, AT THE START: only the quiet channel stays, whichever is listed first", async () => {
      for (const [first, second] of [
        [named("a", [SENTINEL]), named("b")],
        [named("b"), named("a", [SENTINEL])],
      ]) {
        vi.resetModules();
        stubVaultLookup(VAULT_APP);
        const sync = makeSync(first, second);
        await bootWith(sync);
        expect(sync.list().map((r) => r.meta.name)).toEqual(["a"]);
        expect(sync.add).not.toHaveBeenCalled();
      }
    });

    it("SECOND ONE, LATER: goes without a question about a vault that is known", async () => {
      const server = stubVaultLookup(VAULT_APP);
      const sync = makeSync(named("a", [SENTINEL]));
      await bootWith(sync);
      await pass(5 * MINUTE);
      const asked = driveQuestions(server);
      sync.put(named("b"));
      await pass(LOOK);
      expect(sync.list().map((r) => r.meta.name)).toEqual(["a"]);
      expect(driveQuestions(server)).toBe(asked);
    });

    it("REMOVED AND ADDED AGAIN: is replaced, and the drive is shown", async () => {
      stubVaultLookup(VAULT_APP);
      const sync = makeSync(named("remote-1"));
      await bootWith(sync);
      for (const r of sync.list()) sync.drop(r.meta.name);
      phSlot().drives = [];
      await pass(5 * MINUTE);
      sync.put(named("again"));
      await pass(LOOK);
      expect(quiet(sync)).toEqual([true]);
      expect(phSlot().drives).toHaveLength(1);
    });

    it("LISTED WRONGLY: is replaced when Connect learns minutes later that it is a vault", async () => {
      stubVaultLookup(VAULT_APP);
      const listedAs = (preferredEditor: string) => [
        { header: { id: DRIVE_ID, meta: { preferredEditor } } },
      ];
      const sync = makeSync(named("remote-1"));
      await bootWith(sync, "0xabc", { drives: listedAs("power-bd") });
      await pass(5 * MINUTE);
      expect(quiet(sync)).toEqual([false]);
      phSlot().drives = listedAs(VAULT_APP);
      await pass(LOOK);
      expect(quiet(sync)).toEqual([true]);
    });

    it("FAILING: the drive keeps its channel, is tried again, and is named once in a warning", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      stubVaultLookup(VAULT_APP);
      const sync = makeSync(named("remote-1"));
      const works = sync.add.getMockImplementation();
      sync.add.mockImplementation(() => Promise.reject(new Error("offline")));
      await bootWith(sync);
      await pass(5 * MINUTE);
      expect(sync.list().map((r) => r.meta.name)).toEqual(["remote-1"]);
      const aboutTheDrive = warn.mock.calls.filter((call) =>
        String(call[0]).includes(DRIVE_ID.slice(0, 8)),
      );
      expect(aboutTheDrive).toHaveLength(1);

      sync.add.mockImplementation(works!);
      await pass(2 * LOOK);
      expect(quiet(sync)).toEqual([true]);
      warn.mockRestore();
    });

    it("FAILING: a vault's plain channel stops asking even so", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      stubVaultLookup(VAULT_APP);
      const plain = named("remote-1");
      const pause = vi.fn();
      plain.channel = { poller: { pause } };
      const sync = makeSync(plain);
      sync.add.mockImplementation(() => Promise.reject(new Error("offline")));
      await bootWith(sync);
      expect(quiet(sync)).toEqual([false]);
      expect(pause).toHaveBeenCalled();
    });

    it("HALF DONE: a late vault whose content didn't come at first is shown once it does", async () => {
      stubVaultLookup(VAULT_APP);
      const get = vi.fn(() => Promise.reject(new Error("offline")));
      enableRemoteFirstMock.mockReturnValue({ remoteClient: { get } });
      const sync = makeSync();
      await bootWith(sync);
      await pass(3 * MINUTE);
      sync.put(named("late"));
      await pass(LOOK);
      expect(quiet(sync)).toEqual([true]);
      expect(phSlot().drives ?? []).toHaveLength(0);
      get.mockImplementation((() =>
        Promise.resolve({ header: { id: DRIVE_ID } })) as never);
      await pass(2 * LOOK);
      expect(phSlot().drives).toHaveLength(1);
      await pass(5 * LOOK);
      expect(get).toHaveBeenCalledTimes(2);
    });

    it("STILL STARTING: a plain channel whose own start fails afterwards takes nothing with it", async () => {
      stubVaultLookup(VAULT_APP);
      const sync = makeSync(named("remote-1"));
      await bootWith(sync);
      // The manager then drops the channel by its name (dropRemoteAfterFailedInit).
      sync.drop("remote-1");
      expect(quiet(sync)).toEqual([true]);
    });

    it("AT REST: asks the server nothing more, and never touches another app's drive", async () => {
      const OTHER = "11111111-0000-4000-8000-000000000000";
      const NO_APP = "22222222-0000-4000-8000-000000000000";
      const server = vi.fn((url: string, _init?: RequestInit) =>
        Promise.resolve(
          url.endsWith(DRIVE_ID)
            ? driveInfo(VAULT_APP)
            : Response.json({ id: NO_APP, slug: "x", meta: {} }),
        ),
      );
      vi.stubGlobal("fetch", server);
      const of = (driveId: string, name: string) => {
        const remote = named(name);
        remote.meta.collectionId = { driveId };
        return remote;
      };
      const sync = makeSync(
        named("a", [SENTINEL]),
        of(OTHER, "b"),
        of(NO_APP, "c"),
      );
      await bootWith(sync, "0xabc", {
        drives: [
          { header: { id: OTHER, meta: { preferredEditor: "power-bd" } } },
        ],
      });
      await pass(3 * MINUTE);
      const asked = driveQuestions(server);
      const looks = sync.list.mock.calls.length;
      await pass(10 * MINUTE);
      expect(asked).toBe(2);
      expect(driveQuestions(server)).toBe(2);
      expect(sync.list.mock.calls.length - looks).toBeLessThanOrEqual(25);
      expect(sync.list().map((r) => r.meta.name)).toEqual(["a", "b", "c"]);
      expect(sync.add).not.toHaveBeenCalled();
      expect(sync.remove).not.toHaveBeenCalled();
    });

    it("HIDDEN: an unseen page does not look, and looks at once when it is seen again", async () => {
      stubVaultLookup(VAULT_APP);
      const sync = makeSync();
      await bootWith(sync);
      await pass(3 * MINUTE);
      page.visibilityState = "hidden";
      sync.put(named("late"));
      const looks = sync.list.mock.calls.length;
      await pass(5 * MINUTE);
      expect(sync.list.mock.calls.length).toBe(looks);
      page.visibilityState = "visible";
      listeners.get("visibilitychange")?.();
      await pass(10);
      expect(quiet(sync)).toEqual([true]);
    });

    it("DESKTOP HOST: a host declared later ends the looks too", async () => {
      stubVaultLookup(VAULT_APP);
      const sync = makeSync();
      await bootWith(sync);
      await pass(3 * MINUTE);
      const looks = sync.list.mock.calls.length;
      vi.stubGlobal("__knowledgeVaultHost", {
        kind: "desktop",
        switchboardOrigin: "http://127.0.0.1:4201",
      });
      await pass(5 * MINUTE);
      expect(sync.list.mock.calls.length).toBe(looks);
    });
  });

  describe("boot-time hydration & recovery backoff", () => {
    it("skips re-hydrating an unchanged drive on the first 180s tick", async () => {
      const STAMP = "2026-12-27T10:00:00.000Z";
      const fetchMock = vi.fn((_url: unknown, init?: { body?: string }) => {
        const body = String(init?.body ?? "");
        if (body.includes("lastModifiedAtUtcIso")) {
          return Promise.resolve({
            ok: true,
            json: () =>
              Promise.resolve({
                data: {
                  document: { document: { lastModifiedAtUtcIso: STAMP } },
                },
              }),
          });
        }
        return Promise.resolve(driveInfo(VAULT_APP));
      });
      vi.stubGlobal("fetch", fetchMock);
      const getDrive = vi.fn(async () => ({
        header: {
          id: DRIVE_ID,
          lastModifiedAtUtcIso: STAMP,
          meta: { preferredEditor: VAULT_APP },
        },
        state: { global: { nodes: [] } },
      }));
      enableRemoteFirstMock.mockReturnValue({
        remoteClient: { get: getDrive },
      });
      vi.stubGlobal("document", { visibilityState: "visible" });
      vi.stubGlobal("window", globalThis);
      vi.stubGlobal("location", { pathname: "/", search: "" });
      const sync = makeSync(makeRemote([SENTINEL]));
      vi.stubGlobal("ph", {
        drives: [],
        reactorClient: {},
        reactorClientModule: {
          reactorModule: { syncModule: { syncManager: sync } },
        },
      });
      const { startRemoteFirstBoot } = await import("./boot.js");
      startRemoteFirstBoot();
      await vi.advanceTimersByTimeAsync(1_000);
      expect(getDrive).toHaveBeenCalledTimes(1);

      // 180s later, stamp matches the initial hydration -> 0 redundant full-drive fetches.
      await vi.advanceTimersByTimeAsync(180_000);
      expect(getDrive).toHaveBeenCalledTimes(1);
    });

    it("backs off when a remembered drive is unreachable instead of probing every 400ms", async () => {
      const probes = vi.fn(() => Promise.reject(new Error("offline")));
      vi.stubGlobal("fetch", probes);
      vi.stubGlobal("document", { visibilityState: "visible" });
      vi.stubGlobal("window", globalThis);
      vi.stubGlobal("location", { pathname: "/", search: "" });
      const storage = new Map<string, string>();
      const fakeStorage = {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => void storage.set(k, v),
        removeItem: (k: string) => void storage.delete(k),
      };
      vi.stubGlobal("localStorage", fakeStorage);
      const { createRemoteMemory } = await import("./remote-memory.js");
      createRemoteMemory(fakeStorage).remember({
        driveId: DRIVE_ID,
        name: "remote-1",
        branch: "main",
        scope: ["global"],
        channelConfig: { type: "gql" },
        options: undefined,
      });

      const sync = makeSync(makeRemote([SENTINEL]));
      sync.list.mockReturnValue([]);
      vi.stubGlobal("ph", {
        drives: [],
        renown: {
          user: { address: "0xabc" },
          getBearerToken: () => Promise.resolve("token"),
        },
        reactorClient: {},
        reactorClientModule: {
          reactorModule: { syncModule: { syncManager: sync } },
        },
      });
      const { startRemoteFirstBoot } = await import("./boot.js");
      startRemoteFirstBoot();

      // Advance 20 seconds (past 3s recovery grace -> 17s of 400ms sweeps).
      // Without backoff this fired ~42 probes; with 5s->10s backoff it fires <= 3.
      await vi.advanceTimersByTimeAsync(20_000);
      expect(probes.mock.calls.length).toBeGreaterThanOrEqual(1);
      expect(probes.mock.calls.length).toBeLessThanOrEqual(3);
    });
  });
});
