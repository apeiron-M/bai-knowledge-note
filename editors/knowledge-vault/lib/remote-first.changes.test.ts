/**
 * The vault's cache serves every drive app in the tab. It used to hear only of
 * writes made in this tab, so a page of another app (an Issueyard issue, a
 * Power BD record) kept the state it had first read while a colleague or a bot
 * changed it, until a reload. Connect's sync did bring the change: these tests
 * pin that the cache follows Connect's own change events.
 */
import type { Operation, PHDocument } from "document-model";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VaultDocumentCache, type OperationsPage } from "./remote-first.js";

const doc = (id: string, revision: number) =>
  ({ header: { id, documentType: "issueyard/issue", revision: { global: revision } }, state: { global: {} }, operations: {} }) as unknown as PHDocument;
const revisionOf = (d: PHDocument) => (d.header.revision as Record<string, number>).global;
const updated = (...ids: string[]) => ({ type: "updated", documents: ids.map((id) => doc(id, 0)) });
const settle = () => new Promise((done) => setTimeout(done, 5));

/** A page whose visibility the test sets. */
class Page extends EventTarget {
  visibilityState = "visible";
  show(state: "visible" | "hidden") {
    this.visibilityState = state;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

/**
 * Connect's `addPromiseState` rejects a second promise beside the one it hands
 * out, on purpose (React's error boundary listens to it). The reads that find
 * nothing below are expected.
 */
const expected = (reason: unknown) => {
  if (!String(reason).includes("Document not found")) throw reason;
};

let page: Page;
beforeEach(() => {
  process.on("unhandledRejection", expected);
  page = new Page();
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", page);
});
afterEach(async () => {
  await settle();
  process.off("unhandledRejection", expected);
  vi.unstubAllGlobals();
});

/** A cache over a server whose documents the test changes. */
function overServer(revisions: Record<string, number>) {
  const reads: string[] = [];
  const cache = new VaultDocumentCache((id) => {
    reads.push(id);
    return id in revisions ? Promise.resolve(doc(id, revisions[id])) : Promise.reject(new Error(`Document not found: ${id}`));
  });
  return { cache, reads, revisions };
}

describe("a document changed elsewhere", () => {
  it("is read again while it is on screen, without a pending promise in between", async () => {
    const { cache, revisions } = overServer({ a: 1 });
    await cache.get("a");
    const seen: string[] = [];
    cache.subscribe("a", () => {
      const now = cache.get("a") as unknown as { status: string; value: PHDocument };
      seen.push(`${now.status} ${revisionOf(now.value)}`);
    });
    revisions.a = 2;
    cache.followChanges(updated("a"));
    expect((cache.get("a") as unknown as { status: string }).status).toBe("fulfilled");
    await settle();
    expect(seen).toEqual(["fulfilled 2"]);
  });

  it("reaches a list that holds it", async () => {
    const { cache, revisions } = overServer({ a: 1, b: 1 });
    await cache.getBatch(["a", "b"]);
    cache.subscribe(["a", "b"], () => undefined);
    revisions.b = 5;
    cache.followChanges(updated("b"));
    await settle();
    expect((await cache.getBatch(["a", "b"])).map(revisionOf)).toEqual([1, 5]);
  });

  it("is not read while nothing shows it, and is once something does", async () => {
    const { cache, reads, revisions } = overServer({ a: 1 });
    const leave = cache.subscribe("a", () => undefined);
    await cache.get("a");
    leave();
    revisions.a = 2;
    for (let i = 0; i < 20; i += 1) cache.followChanges(updated("a"));
    await settle();
    expect(reads).toEqual(["a"]);
    // The app is opened again: the held state at once, the new one right after.
    const back = vi.fn();
    cache.subscribe("a", back);
    expect(revisionOf(await cache.get("a"))).toBe(1);
    await settle();
    expect(back).toHaveBeenCalledTimes(1);
    expect(revisionOf(await cache.get("a"))).toBe(2);
    expect(reads).toEqual(["a", "a"]);
  });

  it("waits while the tab is hidden and is read when it is looked at", async () => {
    const { cache, reads, revisions } = overServer({ a: 1 });
    await cache.get("a");
    cache.subscribe("a", () => undefined);
    page.show("hidden");
    revisions.a = 2;
    cache.followChanges(updated("a"));
    await settle();
    expect(reads).toHaveLength(1);
    page.show("visible");
    await settle();
    expect(revisionOf(await cache.get("a"))).toBe(2);
  });

  it("is read once more when it changes again during the read", async () => {
    const revisions = { a: 1 };
    const answers: Array<() => void> = [];
    const cache = new VaultDocumentCache((id) => {
      const answer = doc(id, revisions.a);
      return new Promise((done) => answers.push(() => done(answer)));
    });
    const first = cache.get("a");
    answers.shift()?.();
    await first;
    cache.subscribe("a", () => undefined);
    revisions.a = 2;
    cache.followChanges(updated("a"));
    revisions.a = 3;
    cache.followChanges(updated("a"));
    answers.shift()?.();
    await settle();
    answers.shift()?.();
    await settle();
    expect(answers).toHaveLength(0);
    expect(revisionOf(await cache.get("a"))).toBe(3);
  });

  it("changed during its first read is read again after it", async () => {
    const revisions = { a: 1 };
    const answers: Array<() => void> = [];
    const cache = new VaultDocumentCache((id) => {
      const answer = doc(id, revisions.a);
      return new Promise((done) => answers.push(() => done(answer)));
    });
    cache.subscribe("a", () => undefined);
    void cache.get("a");
    revisions.a = 2;
    cache.followChanges(updated("a"));
    answers.shift()?.();
    await settle();
    answers.shift()?.();
    await settle();
    expect(revisionOf(await cache.get("a"))).toBe(2);
  });

  it("opens once it exists, after a first read that found nothing", async () => {
    const { cache, revisions } = overServer({});
    const told = vi.fn();
    cache.subscribe("a", told);
    await expect(cache.get("a")).rejects.toThrow("not found");
    revisions.a = 1;
    cache.followChanges({ type: "created", documents: [doc("a", 0)] });
    expect(told).toHaveBeenCalled();
    expect(revisionOf(await cache.get("a"))).toBe(1);
  });

  it("is dropped when it was deleted, and a document nobody asked for is left alone", async () => {
    const { cache, reads, revisions } = overServer({ a: 1 });
    await cache.get("a");
    const told = vi.fn();
    cache.subscribe("a", told);
    delete revisions.a;
    cache.followChanges({ type: "deleted", documents: [], context: { childId: "a" } });
    expect(told).toHaveBeenCalled();
    await expect(cache.get("a")).rejects.toThrow("not found");
    cache.followChanges(updated("never-opened"));
    await settle();
    expect(reads).toEqual(["a", "a"]);
  });
});

describe("the history of a document changed elsewhere", () => {
  it("keeps what is shown and adds only what is new", async () => {
    const log = [0, 1, 2].map((index) => ({ index }) as unknown as Operation);
    const asked: Array<number | undefined> = [];
    const cache = new VaultDocumentCache(
      () => Promise.reject(new Error("no reads")),
      (_id, _scope, _cursor, _limit, _signal, since): Promise<OperationsPage> => {
        asked.push(since);
        return Promise.resolve({ results: log.filter((o) => o.index >= (since ?? 0)) });
      },
    );
    cache.loadOperations("a", "global", 100);
    await settle();
    log.push({ index: 3 } as unknown as Operation);
    const shown: number[] = [];
    cache.subscribeOperations("a", () => shown.push(cache.getOperationsState("a", "global").operations.length));
    cache.followChanges(updated("a"));
    await settle();
    expect(shown).toEqual([3, 4]);
    expect(asked).toEqual([undefined, 3]);
    expect(cache.getOperationsState("a", "global").operations.map((o) => o.index)).toEqual([0, 1, 2, 3]);
  });
});

describe("the vault's swap", () => {
  it("follows Connect's client, and stops when it hands the page back", async () => {
    vi.resetModules();
    vi.doMock("../../shared/authed-fetch.js", () => ({ getBearerToken: () => Promise.resolve(undefined) }));
    const listeners = new Set<(event: unknown) => void>();
    const subscribe = (_search: unknown, listener: (event: unknown) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    };
    const get = () => Promise.reject(new Error("Document not found"));
    const reactorClient = { get, subscribe, read: { get, subscribe }, write: {} };
    vi.stubGlobal("window", Object.assign(new EventTarget(), { ph: { reactorClient } }));
    const { enableRemoteFirst, VaultDocumentCache: Cache } = await import("./remote-first.js");
    const follow = vi.spyOn(Cache.prototype, "followChanges");
    const handle = enableRemoteFirst({ endpoint: "https://switchboard.example/graphql", driveId: "vault" });
    expect(listeners.size).toBe(1);
    for (const listener of listeners) listener(updated("a"));
    expect(follow).toHaveBeenCalledTimes(1);
    handle.restore();
    expect(listeners.size).toBe(0);
  });
});
