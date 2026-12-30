/**
 * Connect 6.2.3-dev.90 resolves the node a URL opens through
 * `reactorClient.read.drives` and dispatches every editor write through
 * `reactorClient.write.execute`, the client halves of 6.2.3-dev.85. In
 * remote-first mode (Connect replicating, the vault's channel neutralised) both
 * must reach the Switchboard: on the local replica the router finds no node and
 * drops it from the URL (a source "opens" and closes in under a second), and a
 * write lands where nothing syncs it.
 *
 * These run the reactor-browser functions Connect itself calls (`getDriveNode`,
 * `loadDriveNodes`, `dispatchActions`) against the client `enableRemoteFirst`
 * installs, so a Connect that moves these calls again fails here instead of on
 * my-vault.vetra.io. Only the network client is replaced.
 *
 * Since 6.2.3-dev.91 a new document is base-reducer 3, and the document
 * toolbar undoes one through the client instead of dispatching UNDO
 * (design-system `useBaseReducer3UndoRedo`): `undoRedoAvailability`, `undo`
 * and `redo` on the client itself. The last two tests make those calls, and
 * check that the real Switchboard client answers them.
 */
import type * as ReactorBrowser from "@powerhousedao/reactor-browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Call = { half: string; method: string; args: unknown[] };
const remoteCalls = vi.hoisted(() => [] as Call[]);
const announce = vi.hoisted(() => vi.fn());

const VAULT = "vault-drive";
const SOURCE = { id: "src-1", name: "CD Weekly Demo", kind: "file", documentType: "bai/source", parentFolder: null };
/** What the Switchboard says an undo or redo of the source would do. */
const AVAILABILITY = vi.hoisted(() => ({ canUndo: true, canRedo: false }));
const TARGETS = vi.hoisted(() => ({ undo: ["a1"], redo: [] }));
/** What the Switchboard's job says each action of the next write did; Connect reads rejections from it. */
const JOB_RESULT = vi.hoisted(() => ({ actions: [] as unknown[] }));
const sourceDocument = {
  header: { id: "src-1", documentType: "bai/source", branch: "main", revision: { global: 3 } },
  state: { global: {} },
  operations: { global: [] },
};

vi.mock("@powerhousedao/reactor-browser", async (importOriginal) => {
  const real = await importOriginal<typeof ReactorBrowser>();
  /** The Switchboard as the vault's GraphQL client reaches it: it holds the vault's nodes and documents. */
  class FakeSwitchboardClient {
    private record = (half: string, method: string, args: unknown[]) => remoteCalls.push({ half, method, args });
    get = vi.fn((...args: unknown[]) => Promise.resolve((this.record("", "get", args), sourceDocument)));
    getOperations = vi.fn((...args: unknown[]) => Promise.resolve((this.record("", "getOperations", args), { results: [] })));
    undo = vi.fn((...args: unknown[]) => Promise.resolve((this.record("", "undo", args), sourceDocument)));
    redo = vi.fn((...args: unknown[]) => Promise.resolve((this.record("", "redo", args), sourceDocument)));
    undoRedoAvailability = vi.fn((...args: unknown[]) => Promise.resolve((this.record("", "undoRedoAvailability", args), AVAILABILITY)));
    undoRedoTargets = vi.fn((...args: unknown[]) => Promise.resolve((this.record("", "undoRedoTargets", args), TARGETS)));
    read = {
      get: (...args: unknown[]) => Promise.resolve((this.record("read", "get", args), sourceDocument)),
      getOperations: (...args: unknown[]) => Promise.resolve((this.record("read", "getOperations", args), { results: [] })),
      drives: {
        getNode: (...args: unknown[]) => Promise.resolve((this.record("read.drives", "getNode", args), SOURCE)),
        listNodes: (...args: unknown[]) => Promise.resolve((this.record("read.drives", "listNodes", args), { results: [SOURCE], nextCursor: undefined })),
      },
    };
    write = {
      execute: (...args: unknown[]) => {
        this.record("write", "execute", args);
        const receipt = Promise.resolve({ job: { id: "job-1", documentId: "src-1", status: "READ_READY", result: { actions: JOB_RESULT.actions } }, documentId: "src-1", branch: "main" });
        return Promise.resolve({ written: receipt, readable: receipt, document: () => Promise.resolve(sourceDocument) });
      },
      create: (...args: unknown[]) => Promise.resolve((this.record("write", "create", args), { document: () => Promise.resolve(sourceDocument) })),
      deleteDocument: (...args: unknown[]) => Promise.resolve((this.record("write", "deleteDocument", args), { document: () => Promise.resolve(undefined) })),
    };
  }
  return { ...real, GraphQLReactorClient: FakeSwitchboardClient, createClient: vi.fn(() => ({})) };
});
vi.mock("../../shared/authed-fetch.js", () => ({ getBearerToken: vi.fn(() => Promise.resolve(undefined)) }));
vi.mock("../../shared/notify.js", () => ({ notifyRequestError: vi.fn() }));
vi.mock("./remote-reactor.js", () => ({ announceDocumentMutation: announce }));

/** Connect's own client over the in-browser replica, which this mode keeps empty of the vault. */
function localReplica() {
  const calls: string[] = [];
  const refuse = (what: string) => () => {
    calls.push(what);
    return Promise.reject(new Error(`${what}: not in the local replica`));
  };
  return {
    calls,
    client: {
      get: refuse("get"),
      undo: refuse("undo"),
      redo: refuse("redo"),
      undoRedoAvailability: refuse("undoRedoAvailability"),
      undoRedoTargets: refuse("undoRedoTargets"),
      read: {
        get: refuse("read.get"),
        getDocumentModelModules: () => Promise.resolve((calls.push("read.getDocumentModelModules"), [])),
        drives: {
          getNode: refuse("read.drives.getNode"),
          listNodes: () => Promise.resolve((calls.push("read.drives.listNodes"), { results: [], nextCursor: undefined })),
        },
      },
      write: {
        execute: refuse("write.execute"),
        drives: { addFile: () => Promise.resolve((calls.push("write.drives.addFile"), undefined)) },
      },
    },
  };
}

function stubWindow(ph: Record<string, unknown>) {
  vi.stubGlobal("window", { ph, addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() });
}

/** Connect as it boots: a store bound to the window holding its client over the local replica, then the vault's remote-first layer. */
async function remoteFirstConnect() {
  const local = localReplica();
  stubWindow({});
  const browser = await import("@powerhousedao/reactor-browser");
  const store = browser.createPHStore();
  browser.bindPHStoreToWindow(store);
  browser.setReactorClient(local.client as never);
  // The vault is on screen.
  Object.assign(store, {
    drives: [{ header: { id: VAULT, slug: "powerhouse-knowledge", meta: { preferredEditor: "knowledge-vault" } }, state: { global: { nodes: [] } } }],
    selectedDriveId: VAULT,
  });
  const { enableRemoteFirst } = await import("./remote-first.js");
  enableRemoteFirst({ endpoint: "https://switchboard.example/graphql", driveId: VAULT, driveSlug: "powerhouse-knowledge" });
  const ph = store as unknown as Record<string, unknown>;
  expect(ph.reactorClient).not.toBe(local.client); // the vault's client is in the slot Connect's functions read
  return { local, ph, browser };
}

describe("remote-first under Connect's read and write halves (6.2.3-dev.90)", () => {
  beforeEach(() => {
    vi.resetModules();
    remoteCalls.length = 0;
    JOB_RESULT.actions = [];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("the router resolves a vault document's node through the Switchboard, so the document opens", async () => {
    const { local, ph, browser } = await remoteFirstConnect();
    const node = await browser.getDriveNode(VAULT, "src-1", { store: ph, refresh: true });
    expect(node).toEqual(SOURCE);
    expect(remoteCalls).toContainEqual({ half: "read.drives", method: "getNode", args: [VAULT, "src-1"] });
    expect(local.calls).not.toContain("read.drives.getNode");
  });

  it("the drive's node listing comes from the Switchboard too", async () => {
    const { local, ph, browser } = await remoteFirstConnect();
    expect(await browser.loadDriveNodes(VAULT, { store: ph, refresh: true })).toEqual([SOURCE]);
    expect(remoteCalls.some((c) => c.half === "read.drives" && c.method === "listNodes" && c.args[0] === VAULT)).toBe(true);
    expect(local.calls).not.toContain("read.drives.listNodes");
  });

  it("an editor's dispatch writes through the Switchboard and announces the write once it reads back", async () => {
    const { local, browser } = await remoteFirstConnect();
    const action = { id: "a1", type: "SET_TITLE", input: { title: "x" }, scope: "global", timestampUtcMs: new Date().toISOString() };
    const result = await browser.dispatchActions(action as never, sourceDocument as never);
    expect(result).toEqual(sourceDocument);
    expect(remoteCalls.some((c) => c.half === "write" && c.method === "execute" && c.args[0] === "src-1")).toBe(true);
    expect(local.calls).not.toContain("write.execute");
    expect(announce).toHaveBeenCalledWith("src-1");
  });

  it("an action the Switchboard's reducer rejected reaches the editor's error callback (6.3.0-dev.25)", async () => {
    const { browser } = await remoteFirstConnect();
    JOB_RESULT.actions = [{ kind: "reducer-error", actionId: "a1", scope: "global", index: 4, message: "Description exceeds 200 characters", name: "DescriptionTooLongError", code: "DESCRIPTION_TOO_LONG" }];
    const action = { id: "a1", type: "SET_DESCRIPTION", input: { description: "x" }, scope: "global", timestampUtcMs: new Date().toISOString() };
    const onErrors = vi.fn();
    await browser.dispatchActions(action as never, sourceDocument as never, onErrors);
    expect(onErrors).toHaveBeenCalledTimes(1);
    expect(onErrors.mock.calls[0][0]).toMatchObject([
      { name: "OperationRejectedError", message: "Description exceeds 200 characters", documentId: "src-1", actionType: "SET_DESCRIPTION", errorCode: "DESCRIPTION_TOO_LONG" },
    ]);
  });

  it("another drive's nodes, the model registry and drive writes stay on the local replica", async () => {
    const { local, ph, browser } = await remoteFirstConnect();
    expect(await browser.getDriveNode("another-drive", "n1", { store: ph, refresh: true })).toBeUndefined();
    expect(local.calls).toContain("read.drives.getNode");
    const client = ph.reactorClient as { read: { getDocumentModelModules(): Promise<unknown> }; write: { drives: { addFile(): Promise<unknown> } } };
    await client.read.getDocumentModelModules();
    await client.write.drives.addFile();
    expect(local.calls).toEqual(expect.arrayContaining(["read.getDocumentModelModules", "write.drives.addFile"]));
    expect(remoteCalls.filter((c) => c.half === "read.drives")).toEqual([]);
  });

  it("the toolbar's undo and redo of a base-reducer 3 document reach the Switchboard and announce the write", async () => {
    const { local, ph } = await remoteFirstConnect();
    const client = ph.reactorClient as Record<"undo" | "redo" | "undoRedoAvailability" | "undoRedoTargets", (id: string, scope: string) => Promise<unknown>>;
    expect(await client.undoRedoAvailability("src-1", "global")).toEqual(AVAILABILITY);
    expect(await client.undoRedoTargets("src-1", "global")).toEqual(TARGETS);
    expect(announce).not.toHaveBeenCalled(); // asking what an undo would do writes nothing
    expect(await client.undo("src-1", "global")).toEqual(sourceDocument);
    expect(await client.redo("src-1", "global")).toEqual(sourceDocument);
    for (const method of ["undoRedoAvailability", "undoRedoTargets", "undo", "redo"]) {
      expect(remoteCalls).toContainEqual({ half: "", method, args: ["src-1", "global"] });
    }
    // The replica is asked once whether it holds the document (it does not: see
    // remote-first.browser-only.test.ts), and never for the undo itself.
    expect(local.calls).toEqual(["read.get"]);
    expect(announce).toHaveBeenCalledTimes(2);
    expect(announce).toHaveBeenCalledWith("src-1");
  });

  it("the real Switchboard client answers those calls: the fake above stands in for something that exists", async () => {
    const real = await vi.importActual<typeof ReactorBrowser>("@powerhousedao/reactor-browser");
    const client = new real.GraphQLReactorClient({ url: "https://switchboard.example/graphql", graphqlClient: {} as never, documentModels: () => [] }) as unknown as Record<string, unknown>;
    const missing = ["undoRedoAvailability", "undoRedoTargets", "undo", "redo"].filter((method) => typeof client[method] !== "function");
    expect(missing).toEqual([]);
  });
});
