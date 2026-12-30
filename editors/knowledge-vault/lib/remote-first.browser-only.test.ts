/**
 * `window.ph` has one client and one cache for every drive app in Connect. The
 * vault's stand in both for the vault's documents only: another app's stay with
 * Connect's own client and cache, whoever holds them. Billing keeps a private
 * invoice draft in the browser and nowhere else; its content must never be sent
 * to a server, and it must open for a reader the Switchboard refuses.
 *
 * These tests run Connect's own `dispatchActions` against the swap.
 */
import type * as ReactorBrowser from "@powerhousedao/reactor-browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const remoteCalls = vi.hoisted(() => [] as string[]);

const VAULT = "vault-drive";
const doc = (id: string, documentType: string) => ({
  header: { id, documentType, branch: "main", revision: { global: 0 } },
  state: { global: {} },
  operations: { global: [] },
});
/** A Billing draft: in this browser, not on the Switchboard. */
const draft = doc("draft-1", "powerhouse/invoice");
/** A vault note: on the Switchboard, not in this browser. */
const note = vi.hoisted(() => ({
  header: { id: "note-1", documentType: "bai/knowledge-note", branch: "main", revision: { global: 0 } },
  state: { global: {} },
  operations: { global: [] },
}));
/** Another app's record: on the Switchboard, with a copy in this browser. */
const record = vi.hoisted(() => ({
  header: { id: "record-1", documentType: "powerbd/record", branch: "main", revision: { global: 0 } },
  state: { global: {} },
  operations: { global: [] },
}));

vi.mock("@powerhousedao/reactor-browser", async (importOriginal) => {
  const real = await importOriginal<typeof ReactorBrowser>();
  class FakeSwitchboardClient {
    private held: Record<string, unknown> = { "note-1": note, "record-1": record };
    private answer = (what: string, value: (id: string) => unknown) => (id: string) => {
      remoteCalls.push(`${what} ${id}`);
      return id in this.held
        ? Promise.resolve(value(id))
        : Promise.reject(new Error(`Failed to fetch document: Document not found: ${id}`));
    };
    /** What a write's stages resolve to: Connect reads the rejected actions from `job.result`. */
    private receipt = (id: string) => Promise.resolve({ job: { id: "", documentId: id, status: "READ_READY" }, documentId: id, branch: "main" });
    private handle = (id: string) => ({ written: this.receipt(id), readable: this.receipt(id), document: () => Promise.resolve(this.held[id]) });
    get = this.answer("get", (id) => this.held[id]);
    getOperations = this.answer("getOperations", () => ({ results: [] }));
    read = { get: this.answer("read.get", (id) => this.held[id]), getOperations: this.answer("read.getOperations", () => ({ results: [] })), drives: {} };
    write = { execute: this.answer("write.execute", this.handle), deleteDocument: this.answer("write.deleteDocument", this.handle) };
  }
  return { ...real, GraphQLReactorClient: FakeSwitchboardClient, createClient: vi.fn(() => ({})) };
});
vi.mock("../../shared/authed-fetch.js", () => ({ getBearerToken: vi.fn(() => Promise.resolve(undefined)) }));
vi.mock("../../shared/notify.js", () => ({ notifyRequestError: vi.fn() }));
vi.mock("./remote-reactor.js", () => ({ announceDocumentMutation: vi.fn() }));

/** Connect's own client over the browser's reactor: the draft, and a copy of the Power BD record. */
function browserReactor() {
  const calls: string[] = [];
  const held: Record<string, unknown> = { "draft-1": draft, "record-1": record };
  const answer = (what: string, value: (id: string) => unknown) => (id: string) => {
    calls.push(`${what} ${id}`);
    return id in held ? Promise.resolve(value(id)) : Promise.reject(new Error(`Document not found: ${id}`));
  };
  const receipt = (id: string) => Promise.resolve({ job: { id: "", documentId: id, status: "READ_READY" }, documentId: id, branch: "main" });
  const handle = (id: string) => ({ written: receipt(id), readable: receipt(id), document: () => Promise.resolve(held[id]) });
  return {
    calls,
    client: {
      get: answer("get", (id) => held[id]),
      subscribe: () => () => {},
      read: { get: answer("read.get", (id) => held[id]), getOperations: answer("read.getOperations", () => ({ results: [] })), subscribe: () => () => {}, drives: {} },
      write: { execute: answer("write.execute", handle) },
    },
  };
}

const SALES = "sales-drive";
const drive = (id: string, app: string, ...nodes: string[]) => ({
  header: { id, slug: id, meta: { preferredEditor: app } },
  state: { global: { nodes: nodes.map((node) => ({ id: node })) } },
});

/** Connect booted with its own client and cache, then the vault's swap; `onScreen` is the drive that is open. */
async function connectWithVault(onScreen = VAULT) {
  const browser = browserReactor();
  vi.stubGlobal("window", { ph: {}, addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() });
  const sdk = await import("@powerhousedao/reactor-browser");
  const store = sdk.createPHStore();
  sdk.bindPHStoreToWindow(store);
  Object.assign(store, {
    drives: [drive(VAULT, "knowledge-vault", "note-1"), drive(SALES, "sales-app", "record-1")],
    selectedDriveId: onScreen,
  });
  sdk.setReactorClient(browser.client as never);
  const connectCache = new sdk.DocumentCache(browser.client as never);
  sdk.setDocumentCache(connectCache);
  const { enableRemoteFirst } = await import("./remote-first.js");
  enableRemoteFirst({ endpoint: "https://switchboard.example/graphql", driveId: VAULT });
  const ph = store as unknown as { documentCache: ReactorBrowser.IDocumentCache };
  const open = () => enableRemoteFirst({ endpoint: "https://switchboard.example/graphql", driveId: VAULT });
  return { browser, sdk, ph, connectCache, open };
}

const edit = { type: "EDIT_INVOICE", input: { amount: 1200 }, scope: "global" } as never;
const sentContent = () => remoteCalls.filter((call) => call.startsWith("write.") || call.startsWith("execute"));

describe("remote-first and a document only this browser holds", () => {
  beforeEach(() => {
    vi.resetModules();
    remoteCalls.length = 0;
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("opens a browser-only draft: the Switchboard has no such document, the browser does", async () => {
    const { ph, connectCache } = await connectWithVault();

    expect(await ph.documentCache.get("draft-1")).toBe(draft);
    // From here on it is Connect's cache that serves it, changes included.
    expect(ph.documentCache.get("draft-1")).toBe(connectCache.get("draft-1"));
  });

  it("writes an edit of the draft in the browser, and sends none of it to the Switchboard", async () => {
    const { browser, sdk, ph } = await connectWithVault();
    await ph.documentCache.get("draft-1");

    await sdk.dispatchActions(edit, draft as never);

    expect(browser.calls).toContain("write.execute draft-1");
    expect(sentContent()).toEqual([]);
  });

  it("keeps the edit in the browser even when the draft was never read first", async () => {
    const { browser, sdk } = await connectWithVault();

    await sdk.dispatchActions(edit, draft as never);

    expect(browser.calls).toContain("write.execute draft-1");
    expect(sentContent()).toEqual([]);
  });

  it("refuses the edit, sending nothing, when the browser holds the document and the Switchboard cannot be asked", async () => {
    const { BrowserOnlyDocuments } = await import("./remote-first.js");
    const documents = new BrowserOnlyDocuments({
      switchboard: () => Promise.reject(new Error("network down")),
      browser: () => Promise.resolve(draft),
    });

    await expect(documents.holds("draft-1")).rejects.toThrow("network down");
  });

  it("still reads and writes a vault note on the Switchboard", async () => {
    const { browser, sdk, ph } = await connectWithVault();

    expect(await ph.documentCache.get("note-1")).toBe(note);
    await sdk.dispatchActions(edit, note as never);

    expect(remoteCalls).toContain("write.execute note-1");
    expect(browser.calls).toEqual([]); // known to be the Switchboard's from the read: the browser is not even asked
  });

  it.each([VAULT, SALES])("leaves another app's document to Connect's client and cache (open: %s)", async (onScreen) => {
    const { browser, sdk, ph, connectCache } = await connectWithVault(onScreen);

    expect(await ph.documentCache.get("record-1")).toBe(record);
    expect(ph.documentCache.get("record-1")).toBe(connectCache.get("record-1"));
    await sdk.dispatchActions(edit, record as never);

    expect(browser.calls).toContain("write.execute record-1");
    expect(remoteCalls).toEqual([]);
  });

  it("serves a vault's note from the Switchboard on another app's page too, for a link to it", async () => {
    const { browser, sdk, ph } = await connectWithVault(SALES);

    expect(await ph.documentCache.get("note-1")).toBe(note);
    await sdk.dispatchActions(edit, note as never);

    expect(remoteCalls).toContain("write.execute note-1");
    expect(browser.calls).toEqual([]);
  });

  it("is put in place again after another app handed Connect's own client and cache back", async () => {
    const { browser, sdk, ph, connectCache, open } = await connectWithVault();
    const { remoteFirstActiveFor } = await import("./remote-first.js");
    expect(remoteFirstActiveFor(VAULT)).toBe(true);

    // What Power BD and Atelier leave behind when they close.
    sdk.setReactorClient(browser.client as never);
    sdk.setDocumentCache(connectCache);
    expect(remoteFirstActiveFor(VAULT)).toBe(false); // the note's editor waits for the swap

    open();
    expect(remoteFirstActiveFor(VAULT)).toBe(true);
    expect(await ph.documentCache.get("note-1")).toBe(note);
    await sdk.dispatchActions(edit, note as never);
    expect(remoteCalls).toContain("write.execute note-1");
    expect(browser.calls).toEqual([]);
  });

  it("never asks the Switchboard about a draft on its own app's page, so its answer does not matter", async () => {
    const { browser, sdk, ph } = await connectWithVault("billing-drive");

    expect(await ph.documentCache.get("draft-1")).toBe(draft);
    await sdk.dispatchActions(edit, draft as never);

    expect(browser.calls).toContain("write.execute draft-1");
    expect(remoteCalls).toEqual([]);
  });

  it("reports the Switchboard's error for a document neither side holds", async () => {
    const { BrowserOnlyDocuments } = await import("./remote-first.js");
    const switchboard = () => Promise.reject(new Error("Failed to fetch document: Document not found: gone-1"));
    const browser = () => Promise.reject(new Error("not in this browser"));
    const documents = new BrowserOnlyDocuments({ switchboard, browser });

    await expect(documents.read("gone-1", switchboard, browser)).rejects.toThrow("Failed to fetch document: Document not found: gone-1");
    expect(documents.has("gone-1")).toBe(false);
  });

  it("never lets the browser's stub stand in for the vault's own drive", async () => {
    const { BrowserOnlyDocuments } = await import("./remote-first.js");
    const switchboard = () => Promise.reject(new Error("Failed to fetch document: Document not found: vault-drive"));
    const browser = vi.fn(() => Promise.resolve({ stub: true }));
    const documents = new BrowserOnlyDocuments({ switchboard, browser }, [VAULT]);

    await expect(documents.read(VAULT, switchboard, browser)).rejects.toThrow("Document not found: vault-drive");
    expect(await documents.holds(VAULT)).toBe(false);
    expect(browser).not.toHaveBeenCalled();
  });

  it("reports a failure that is not `not found` as it is, without asking the browser", async () => {
    const { BrowserOnlyDocuments } = await import("./remote-first.js");
    const switchboard = () => Promise.reject(new Error("HTTP 401 Authentication required"));
    const browser = vi.fn(() => Promise.resolve(draft));
    const documents = new BrowserOnlyDocuments({ switchboard, browser });

    await expect(documents.read("draft-1", switchboard, browser)).rejects.toThrow("HTTP 401");
    expect(browser).not.toHaveBeenCalled();
  });
});
