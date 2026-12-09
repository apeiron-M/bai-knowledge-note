import { vi, type Mock } from "vitest";
import type { HttpRouteDeps } from "../../subgraphs/http/lib/deps.js";

type Client = HttpRouteDeps["reactorClient"];

/**
 * What the fake reactor does for each write, in documents. The routes write
 * through the client's write half and get a handle back; the fake wraps each
 * answer in a handle that is readable at once, so a test sets up and asserts on
 * documents and ids, not on handles.
 */
export type FakeWrites = {
  /** Answers with the created document. */
  create: Mock;
  /** Answers with the document added to the drive. */
  addFile: Mock;
  /** Deletes the documents it is given the ids of. */
  deleteDocuments: Mock;
};

type Overrides = Partial<Omit<Client, "write">> &
  Partial<Record<keyof FakeWrites, unknown>>;

const writesOf = new WeakMap<object, FakeWrites>();

/** The write fakes of a client made by `createFakeReactorClient`. */
export function fakeWrites(client: Client): FakeWrites {
  const writes = writesOf.get(client);
  if (!writes) throw new Error("not a client from createFakeReactorClient");
  return writes;
}

/** A write that has finished: readable at once, answering with `document`. */
function finished(document: unknown) {
  return {
    written: Promise.resolve(),
    readable: Promise.resolve(),
    document: async () => document,
  };
}

/** A test's own `vi.fn` as it is, so the test can assert on it; anything else in a new one. */
function mockOf(given: unknown, fallback: (...args: never[]) => unknown): Mock {
  if (typeof given === "function" && "mock" in given) return given as Mock;
  return vi.fn((given as typeof fallback | undefined) ?? fallback);
}

export function createFakeReactorClient(overrides: Overrides = {}): Client {
  const { create, addFile, deleteDocuments, ...reads } = overrides;
  const writes: FakeWrites = {
    create: mockOf(create, async (document: unknown) => document),
    addFile: mockOf(addFile, async () => ({
      header: {
        id: "new-doc",
        documentType: "bai/source",
        revision: { document: 2 },
      },
      state: { global: {} },
    })),
    deleteDocuments: mockOf(deleteDocuments, async () => undefined),
  };
  const client = {
    get: vi.fn(async () => ({
      header: {
        id: "doc",
        documentType: "bai/source",
        revision: { global: 0, document: 0 },
      },
      state: { global: {} },
    })) as never,
    getOperations: vi.fn(async () => ({ results: [] })) as never,
    executeAsync: vi.fn(async () => ({ id: "job-1" })) as never,
    waitForJob: vi.fn(async () => ({
      id: "job-1",
      status: "READ_READY",
      error: null,
    })) as never,
    find: vi.fn(async () => ({ results: [] })) as never,
    getDocumentModelModule: vi.fn(async () => ({
      utils: {
        createDocument: () => ({
          header: {
            id: "new-doc",
            documentType: "bai/source",
            name: "",
            revision: {},
          },
          state: { global: {} },
        }),
      },
    })) as never,
    ...reads,
    write: {
      create: async (...args: unknown[]) =>
        finished(await writes.create(...args)),
      deleteDocuments: async (ids: string[], ...rest: unknown[]) => {
        await writes.deleteDocuments(ids, ...rest);
        return ids.map(() => finished(undefined));
      },
      drives: {
        addFile: async (...args: unknown[]) =>
          finished(await writes.addFile(...args)),
      },
    },
  } as unknown as Client;
  writesOf.set(client, writes);
  return client;
}
