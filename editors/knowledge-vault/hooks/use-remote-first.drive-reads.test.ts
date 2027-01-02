/**
 * How often the whole drive is read from the Switchboard after a write. The
 * writes are the ones Connect itself makes (`dispatchActions`, `addFolder`,
 * `renameDriveNode`), through the client `useRemoteFirst` installs. The live
 * feed is down unless a test speaks for it. Only the network client is replaced.
 */
import "../../shared/test/browser-globals.js";
import type * as ReactorBrowser from "@powerhousedao/reactor-browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { announceDocumentMutation } from "../../shared/remote-reactor.js";
import { mountHook, update } from "../../shared/test/mount-hook.js";

const VAULT = "vault-drive";
const SLUG = "powerhouse-knowledge";
const NOTE = "note-1";

type Node = {
  id: string;
  name: string;
  kind: string;
  documentType?: string;
  parentFolder: null;
};
type Write = { type: string; input: { id: string; name: string } };

/** What the Switchboard holds, and which documents it was asked for. */
const server = vi.hoisted(() => ({
  reads: [] as string[],
  noteName: "",
  nodes: [] as unknown[],
  driveReadable: Promise.resolve() as Promise<void>,
  driveAnswer: Promise.resolve() as Promise<void>,
}));
const feed = vi.hoisted(() => ({
  next: undefined as ((result: unknown) => void) | undefined,
}));
const shownDrives = vi.hoisted(() => vi.fn());
const connect = vi.hoisted(() => ({ sync: undefined as unknown }));
const hookState = vi.hoisted(() => {
  const drive = {
    header: { id: "vault-drive", slug: "powerhouse-knowledge" },
    state: { global: { nodes: [{ id: "note-1" }] } },
  };
  return { selected: [drive, () => undefined], drives: [drive] };
});

vi.mock("graphql-ws", () => ({
  createClient: () => ({
    subscribe: (_query: unknown, sink: { next: (result: unknown) => void }) => {
      feed.next = sink.next;
      return () => undefined;
    },
    dispose: () => undefined,
  }),
}));

vi.mock("@powerhousedao/reactor-browser", async (importOriginal) => {
  const real = await importOriginal<typeof ReactorBrowser>();
  const documentOf = (id: string) =>
    id === VAULT
      ? {
          header: {
            id,
            slug: SLUG,
            documentType: "powerhouse/document-drive",
            revision: {},
          },
          state: { global: { nodes: [...server.nodes] } },
          operations: {},
        }
      : {
          header: {
            id,
            name: server.noteName,
            documentType: "bai/knowledge-note",
            branch: "main",
            revision: { global: 1 },
          },
          state: { global: {} },
          operations: { global: [] },
        };
  const read = (id: string) => {
    server.reads.push(id);
    const answer = documentOf(id);
    return (id === VAULT ? server.driveAnswer : Promise.resolve()).then(
      () => answer,
    );
  };
  const apply = (id: string, actions: Write[]) => {
    for (const { type, input } of actions) {
      if (type === "SET_NAME") server.noteName = input.name;
      if (type === "ADD_FOLDER")
        server.nodes = [
          ...server.nodes,
          { ...input, kind: "folder", parentFolder: null },
        ];
      if (type === "UPDATE_NODE")
        server.nodes = (server.nodes as Node[]).map((n) =>
          n.id === input.id ? { ...n, name: input.name } : n,
        );
    }
    return {
      job: {
        id: "job-1",
        documentId: id,
        status: "READ_READY",
        result: { actions: [] },
      },
      documentId: id,
      branch: "main",
    };
  };
  class FakeSwitchboardClient {
    get = read;
    getOperations = () => Promise.resolve({ results: [] });
    read = {
      get: read,
      drives: {
        getNode: (_drive: string, id: string) =>
          Promise.resolve((server.nodes as Node[]).find((n) => n.id === id)),
        listNodes: () =>
          Promise.resolve({ results: server.nodes, nextCursor: undefined }),
      },
    };
    write = {
      execute: (id: string, _branch: string, actions: Write[]) => {
        const readable = (
          id === VAULT ? server.driveReadable : Promise.resolve()
        ).then(() => apply(id, actions));
        return Promise.resolve({
          written: readable,
          readable,
          document: () => readable.then(() => documentOf(id)),
        });
      },
    };
  }
  return {
    ...real,
    GraphQLReactorClient: FakeSwitchboardClient,
    createClient: vi.fn(() => ({})),
    useSelectedDrive: () => hookState.selected,
    useSelectedNode: () => undefined,
    useDrives: () => hookState.drives,
    useSync: () => connect.sync,
    useRenownAuth: () => ({}),
    setDrives: shownDrives,
  };
});

import * as browser from "@powerhousedao/reactor-browser";
import { VAULT_APP_ID } from "../lib/drive-stub.js";
import { useRemoteFirst } from "./use-remote-first.js";

const driveReads = () => server.reads.filter((id) => id === VAULT).length;
const noteReads = () => server.reads.filter((id) => id === NOTE).length;
/** The names in the tree as it was last handed to Connect. */
const shownNames = () => {
  const drives = shownDrives.mock.lastCall?.[0] as
    | { state: { global: { nodes: Node[] } } }[]
    | undefined;
  return drives?.[0].state.global.nodes.map((n) => n.name);
};
const pass = (ms: number) =>
  update(async () => void (await vi.advanceTimersByTimeAsync(ms)));

/** Opens the vault, lets its first reads pass, and starts the count at zero. */
async function openVault() {
  const missing = () => Promise.reject(new Error("not in the local replica"));
  const store = browser.createPHStore();
  browser.bindPHStoreToWindow(store);
  const [vault] = hookState.drives;
  const header = { ...vault.header, meta: { preferredEditor: VAULT_APP_ID } };
  Object.assign(store, {
    drives: [{ ...vault, header }],
    selectedDriveId: VAULT,
  });
  browser.setReactorClient({
    get: missing,
    read: { get: missing, drives: { getNode: missing, listNodes: missing } },
    write: { execute: missing },
  } as never);
  await mountHook(() => useRemoteFirst(), undefined);
  await pass(3_000);
  server.reads.length = 0;
  shownDrives.mockClear();
  return store as unknown as {
    documentCache: { get(id: string): Promise<unknown> };
    reactorClient: {
      write: {
        execute(
          id: string,
          branch: string,
          actions: unknown[],
        ): Promise<{
          readable: Promise<unknown>;
          document(): Promise<unknown>;
        }>;
      };
    };
  };
}

describe("reads of the whole drive after a write", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "Date",
      ],
    });
    server.reads.length = 0;
    server.noteName = "Old name";
    server.nodes = [
      {
        id: NOTE,
        name: "Old name",
        kind: "file",
        documentType: "bai/knowledge-note",
        parentFolder: null,
      },
    ];
    server.driveReadable = Promise.resolve();
    server.driveAnswer = Promise.resolve();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("a text edit of a note reads the note again and the drive not at all", async () => {
    const ph = await openVault();
    const note = await ph.documentCache.get(NOTE);
    server.reads.length = 0;
    const action = {
      id: "a1",
      type: "SET_CONTENT",
      input: { content: "x" },
      scope: "global",
      timestampUtcMs: "0",
    };
    await browser.dispatchActions(action as never, note as never);
    await pass(3_000);
    expect(noteReads()).toBeGreaterThan(0);
    expect(driveReads()).toBe(0);
  });

  it("a rename shows in the tree with the live feed down: one drive read, after the drive has the name", async () => {
    await openVault();
    let release = () => {};
    server.driveReadable = new Promise((resolve) => (release = resolve));
    const renamed = browser.renameDriveNode(VAULT, NOTE, "New name");
    await pass(3_000);
    expect(driveReads()).toBe(0);
    release();
    await renamed;
    await pass(500);
    expect(driveReads()).toBe(1);
    expect(shownNames()).toEqual(["New name"]);
  });

  it("a folder Connect adds shows in the tree after one drive read", async () => {
    await openVault();
    await browser.addFolder(VAULT, "Folder");
    server.reads.length = 0; // Connect reads the drive itself before it adds a folder.
    await pass(500);
    expect(driveReads()).toBe(1);
    expect(shownNames()).toEqual(["Old name", "Folder"]);
  });

  it("a folder added while the drive is being read shows too, after one more read", async () => {
    const ph = await openVault();
    const add = (name: string) =>
      ph.reactorClient.write
        .execute(VAULT, "main", [
          { type: "ADD_FOLDER", input: { id: name, name } },
        ])
        .then((handle) => handle.document());
    let answer = () => {};
    server.driveAnswer = new Promise((resolve) => (answer = resolve));
    await add("First");
    await pass(500);
    expect(driveReads()).toBe(1);
    await add("Second");
    await pass(3_000);
    expect(driveReads()).toBe(1);
    answer();
    await pass(3_000);
    expect(driveReads()).toBe(2);
    expect(shownNames()).toEqual(["Old name", "First", "Second"]);
  });

  it("a drive write whose handle is asked for both readable and document() is one drive read", async () => {
    const ph = await openVault();
    const handle = await ph.reactorClient.write.execute(VAULT, "main", []);
    await handle.readable;
    await handle.document();
    await pass(3_000);
    expect(driveReads()).toBe(1);
  });

  it.each([
    ["the drive's id", () => announceDocumentMutation(VAULT)],
    ["the drive's slug", () => announceDocumentMutation(SLUG)],
    [
      "no identifier",
      () => window.dispatchEvent(new CustomEvent("MutateDocument")),
    ],
    [
      "a burst of drive writes",
      () => [1, 2, 3].forEach(() => announceDocumentMutation(VAULT)),
    ],
    [
      "a note, then the drive",
      () => [NOTE, VAULT].forEach(announceDocumentMutation),
    ],
    [
      "the drive, then a note",
      () => [VAULT, NOTE].forEach(announceDocumentMutation),
    ],
  ])("%s announced: one drive read", async (_what, announce) => {
    await openVault();
    announce();
    await pass(3_000);
    expect(driveReads()).toBe(1);
  });

  it("the live feed still reads the drive for a change of the tree, and not for an edited note", async () => {
    await openVault();
    const note = [{ id: NOTE, documentType: "bai/knowledge-note" }];
    feed.next?.({
      data: {
        documentChanges: { type: "UPDATED", documents: note, context: null },
      },
    });
    await pass(3_000);
    expect(driveReads()).toBe(0);
    feed.next?.({
      data: {
        documentChanges: {
          type: "CHILD_ADDED",
          documents: note,
          context: { parentId: VAULT, childId: NOTE },
        },
      },
    });
    await pass(3_000);
    expect(driveReads()).toBe(1);
  });
});

describe("the drive's sync channels when the vault is opened", () => {
  afterEach(() => {
    connect.sync = undefined;
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("only the quiet one stays, also when it is listed first", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval"] });
    const channel = (name: string, documentId: string[]) => ({
      meta: {
        name,
        collectionId: { driveId: VAULT },
        filter: { documentId, scope: [], branch: "main" },
        channelConfig: {},
        options: { pollBehavior: browser.PollBehavior.Manual },
      },
    });
    let channels = [
      channel("quiet", ["remote-first-sync-nothing"]),
      channel("plain", []),
    ];
    const add = vi.fn();
    connect.sync = {
      list: () => channels,
      add,
      remove: (name: string) => {
        channels = channels.filter((c) => c.meta.name !== name);
        return Promise.resolve();
      },
    };
    // In a page `window` is the global object; here it isn't.
    vi.stubGlobal("ph", {
      reactorClientModule: {
        reactorModule: { syncModule: { syncManager: connect.sync } },
      },
    });
    await openVault();
    expect(channels.map((c) => c.meta.name)).toEqual(["quiet"]);
    expect(add).not.toHaveBeenCalled();
  });
});
