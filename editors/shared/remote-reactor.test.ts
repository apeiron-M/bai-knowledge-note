/**
 * The vault's create, folder, mutate and delete helpers write through the
 * vault's Switchboard client (vault-client.ts), which signs what it pushes,
 * and never through raw GraphQL mutations, which a 6.4 host refuses unsigned.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notifyRequestError = vi.hoisted(() => vi.fn());
const authedGraphQLFetch = vi.hoisted(() => vi.fn());

type Handle = { documentId: string; readable: Promise<unknown> };
const client = vi.hoisted(() => ({
  newDocument: vi.fn(),
  write: { execute: vi.fn(), create: vi.fn(), deleteDocument: vi.fn() },
}));

vi.mock("./vault-client.js", () => ({ vaultWriteClient: () => client }));
vi.mock("./notify.js", () => ({
  notify: vi.fn(),
  notifyGraphQLError: vi.fn(),
  notifyRequestError,
}));
vi.mock("./authed-fetch.js", () => ({ authedGraphQLFetch }));

import {
  createDocumentRemote,
  createFolderRemote,
  deleteDocumentRemote,
  mutateDocumentRemote,
} from "./remote-reactor.js";

const HOST_SLOT = "__knowledgeVaultHost";
const settled = (documentId: string): Handle => ({ documentId, readable: Promise.resolve({}) });

let events: { type: string; identifier: string }[];

beforeEach(() => {
  events = [];
  vi.stubGlobal("window", {
    dispatchEvent: (event: CustomEvent<{ identifier: string }>) => {
      events.push({ type: event.type, identifier: event.detail.identifier });
      return true;
    },
  });
  client.newDocument.mockImplementation(async (documentType: string, options: { name?: string }) => ({
    header: { id: "", documentType, name: options.name },
  }));
  client.write.create.mockResolvedValue(settled("new-doc"));
  client.write.execute.mockImplementation(async (id: string) => settled(id));
  client.write.deleteDocument.mockImplementation(async (id: string) => settled(id));
});

afterEach(() => {
  delete (globalThis as Record<string, unknown>)[HOST_SLOT];
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("mutateDocumentRemote", () => {
  it("sends the batch through the client, in order, one timestamp and increasing ids", async () => {
    await mutateDocumentRemote("doc-1", [
      { type: "SET_TITLE", input: { title: "a" } },
      { type: "SET_DESCRIPTION", input: { description: "b" }, scope: "global" },
      { type: "SET_CONTENT", input: { content: "c" } },
    ]);

    expect(client.write.execute).toHaveBeenCalledTimes(1);
    const [id, branch, actions] = client.write.execute.mock.calls[0] as [
      string,
      string,
      { id: string; type: string; scope: string; timestampUtcMs: string }[],
    ];
    expect([id, branch]).toEqual(["doc-1", "main"]);
    expect(actions.map((a) => a.type)).toEqual(["SET_TITLE", "SET_DESCRIPTION", "SET_CONTENT"]);
    expect(actions.every((a) => a.scope === "global")).toBe(true);
    expect(new Set(actions.map((a) => a.timestampUtcMs)).size).toBe(1);
    expect([...actions.map((a) => a.id)].sort()).toEqual(actions.map((a) => a.id));
    expect(events).toEqual([{ type: "MutateDocument", identifier: "doc-1" }]);
  });

  it("announces only once the write is readable", async () => {
    let release!: () => void;
    client.write.execute.mockResolvedValueOnce({
      documentId: "doc-1",
      readable: new Promise<void>((resolve) => (release = resolve)),
    });
    const pending = mutateDocumentRemote("doc-1", [{ type: "SET_TITLE", input: { title: "a" } }]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(events).toEqual([]);
    release();
    await pending;
    expect(events).toEqual([{ type: "MutateDocument", identifier: "doc-1" }]);
  });

  it("reports a failed job and rethrows it, announcing nothing", async () => {
    const failure = new Error("job failed");
    const readable = Promise.reject(failure);
    readable.catch(() => {});
    client.write.execute.mockResolvedValueOnce({ documentId: "doc-1", readable });

    await expect(
      mutateDocumentRemote("doc-1", [{ type: "SET_TITLE", input: { title: "a" } }]),
    ).rejects.toBe(failure);
    expect(notifyRequestError).toHaveBeenCalledWith(failure);
    expect(events).toEqual([]);
  });

  it("sends nothing for an empty batch", async () => {
    await mutateDocumentRemote("doc-1", []);
    expect(client.write.execute).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });
});

describe("createDocumentRemote", () => {
  it("creates a draft from the client under the drive, then moves it into the folder", async () => {
    const id = await createDocumentRemote({
      documentType: "bai/wbs",
      name: "Envelope — WBS",
      driveId: "drive-1",
      parentFolderId: "folder-1",
    });

    expect(id).toBe("new-doc");
    expect(client.newDocument).toHaveBeenCalledWith("bai/wbs", {
      name: "Envelope — WBS",
      parentIdentifier: "drive-1",
    });
    const [draft, parent] = client.write.create.mock.calls[0] as [{ header: { name: string } }, string];
    expect(draft.header.name).toBe("Envelope — WBS");
    expect(parent).toBe("drive-1");

    const [driveId, , actions] = client.write.execute.mock.calls[0] as [
      string,
      string,
      { type: string; input: unknown }[],
    ];
    expect(driveId).toBe("drive-1");
    expect(actions.map(({ type, input }) => ({ type, input }))).toEqual([
      { type: "MOVE_NODE", input: { srcFolder: "new-doc", targetParentFolder: "folder-1" } },
    ]);
    expect(events).toEqual([{ type: "MutateDocument", identifier: "drive-1" }]);
  });

  it("leaves the document at the drive's root when no folder is named", async () => {
    await createDocumentRemote({ documentType: "bai/source", name: "s", driveId: "drive-1" });
    expect(client.write.create).toHaveBeenCalledTimes(1);
    expect(client.write.execute).not.toHaveBeenCalled();
  });

  it("finds the folder by path on the server's tree", async () => {
    authedGraphQLFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          data: {
            document: {
              document: {
                state: {
                  global: {
                    nodes: [
                      { id: "f-k", kind: "folder", name: "knowledge", parentFolder: null },
                      { id: "f-n", kind: "folder", name: "notes", parentFolder: "f-k" },
                    ],
                  },
                },
              },
            },
          },
        }),
      ),
    );
    await createDocumentRemote({
      documentType: "bai/knowledge-note",
      name: "n",
      driveId: "drive-1",
      targetFolderPath: "knowledge/notes",
    });
    const [, , actions] = client.write.execute.mock.calls[0] as [string, string, { input: unknown }[]];
    expect(actions[0]?.input).toEqual({ srcFolder: "new-doc", targetParentFolder: "f-n" });
  });

  it("reports a refused create and rethrows it", async () => {
    const refusal = new Error("Forbidden");
    client.write.create.mockRejectedValueOnce(refusal);
    await expect(
      createDocumentRemote({ documentType: "bai/source", name: "s", driveId: "drive-1" }),
    ).rejects.toBe(refusal);
    expect(notifyRequestError).toHaveBeenCalledWith(refusal);
    expect(events).toEqual([]);
  });
});

describe("createFolderRemote", () => {
  it("adds the folder with a signed ADD_FOLDER on the drive and returns its id", async () => {
    const id = await createFolderRemote({ driveId: "drive-1", name: "projects", parentFolderId: null });

    const [driveId, , actions] = client.write.execute.mock.calls[0] as [
      string,
      string,
      { type: string; input: unknown }[],
    ];
    expect(driveId).toBe("drive-1");
    expect(actions.map(({ type, input }) => ({ type, input }))).toEqual([
      { type: "ADD_FOLDER", input: { id, name: "projects", parentFolder: null } },
    ]);
    expect(events).toEqual([{ type: "MutateDocument", identifier: "drive-1" }]);
  });
});

describe("deleteDocumentRemote", () => {
  it("deletes through the client and announces the document gone and the drive changed", async () => {
    await deleteDocumentRemote("doc-1", "drive-1");
    expect(client.write.deleteDocument).toHaveBeenCalledWith("doc-1");
    expect(events).toEqual([
      { type: "DeleteDocument", identifier: "doc-1" },
      { type: "MutateDocument", identifier: "drive-1" },
    ]);
  });
});

describe("a host that runs its own engine", () => {
  it("takes the writes itself; the Switchboard client is never asked", async () => {
    const documents = {
      create: vi.fn(async () => "hosted-doc"),
      addFolder: vi.fn(async () => "hosted-folder"),
      mutate: vi.fn(async () => {}),
      remove: vi.fn(async () => {}),
    };
    (globalThis as Record<string, unknown>)[HOST_SLOT] = { kind: "browser", documents };

    await mutateDocumentRemote("doc-1", [{ type: "SET_TITLE", input: { title: "a" } }]);
    await createFolderRemote({ driveId: "drive-1", name: "x" });
    await deleteDocumentRemote("doc-1", "drive-1");

    expect(documents.mutate).toHaveBeenCalledTimes(1);
    expect(documents.addFolder).toHaveBeenCalledTimes(1);
    expect(documents.remove).toHaveBeenCalledTimes(1);
    expect(client.write.execute).not.toHaveBeenCalled();
    expect(client.write.deleteDocument).not.toHaveBeenCalled();
  });
});
