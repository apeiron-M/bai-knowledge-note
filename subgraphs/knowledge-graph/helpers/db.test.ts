import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearDbHandleCache,
  clearDriveIdCache,
  getDb,
  getWritableDb,
  readerOf,
  resolveCanonicalDriveId,
  type GraphSubgraph,
} from "./db.js";
import { Kysely } from "kysely";
import { PGlite } from "@electric-sql/pglite";
import { PGliteDialect } from "kysely-pglite-dialect";
import type { DB } from "../../../processors/graph-indexer/schema.js";
import { spyStatements } from "../../../tests/helpers/spy-statements.js";

function subgraph(get: ReturnType<typeof vi.fn>): GraphSubgraph {
  return { readClient: { get } } as unknown as GraphSubgraph;
}

describe("resolveCanonicalDriveId", () => {
  beforeEach(() => {
    clearDriveIdCache();
    vi.useRealTimers();
  });

  it("resolves a slug to the drive's canonical id", async () => {
    const get = vi.fn(async () => ({ header: { id: "uuid-drive" } }));
    await expect(
      resolveCanonicalDriveId(subgraph(get), "my-slug"),
    ).resolves.toBe("uuid-drive");
  });

  it("fetches the drive once, not once per query", async () => {
    const get = vi.fn(async () => ({ header: { id: "uuid-drive" } }));
    const s = subgraph(get);
    for (let i = 0; i < 5; i++) {
      await expect(resolveCanonicalDriveId(s, "my-slug")).resolves.toBe(
        "uuid-drive",
      );
    }
    // The whole point: the drive document is large and was being fetched and
    // JSON-parsed on every single graph query.
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("re-resolves after the TTL, so a reassigned slug is not served forever", async () => {
    vi.useFakeTimers();
    const get = vi
      .fn()
      .mockResolvedValueOnce({ header: { id: "drive-a" } })
      .mockResolvedValueOnce({ header: { id: "drive-b" } });
    const s = subgraph(get);
    await expect(resolveCanonicalDriveId(s, "slug")).resolves.toBe("drive-a");
    vi.advanceTimersByTime(61_000);
    await expect(resolveCanonicalDriveId(s, "slug")).resolves.toBe("drive-b");
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("does not cache a failure", async () => {
    const get = vi
      .fn()
      .mockRejectedValueOnce(new Error("transient"))
      .mockResolvedValue({ header: { id: "uuid-drive" } });
    const s = subgraph(get);
    // falls back to the input rather than masking the misconfiguration
    await expect(resolveCanonicalDriveId(s, "slug")).resolves.toBe("slug");
    // and the next call retries instead of serving a poisoned entry
    await expect(resolveCanonicalDriveId(s, "slug")).resolves.toBe("uuid-drive");
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("keeps separate entries per identifier", async () => {
    const get = vi.fn(async (id: string) => ({ header: { id: `uuid-${id}` } }));
    const s = subgraph(get);
    await expect(resolveCanonicalDriveId(s, "a")).resolves.toBe("uuid-a");
    await expect(resolveCanonicalDriveId(s, "b")).resolves.toBe("uuid-b");
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("returns a canonical UUID directly without loading the drive document", async () => {
    const uuid = "c5893e1b-1234-4000-8000-000000000001";
    const get = vi.fn();
    const resolveIdOrSlug = vi.fn();
    const s = {
      readClient: { get, resolveIdOrSlug },
    } as unknown as GraphSubgraph;
    await expect(resolveCanonicalDriveId(s, uuid)).resolves.toBe(uuid);
    expect(get).not.toHaveBeenCalled();
    expect(resolveIdOrSlug).not.toHaveBeenCalled();
  });

  it("prefers lightweight resolveIdOrSlug over full drive get and coalesces concurrent slug lookups", async () => {
    const get = vi.fn();
    const resolveIdOrSlug = vi.fn(
      async () => "c5893e1b-1234-4000-8000-000000000002",
    );
    const s = {
      readClient: { get, resolveIdOrSlug },
    } as unknown as GraphSubgraph;
    const results = await Promise.all([
      resolveCanonicalDriveId(s, "vault-slug"),
      resolveCanonicalDriveId(s, "vault-slug"),
      resolveCanonicalDriveId(s, "vault-slug"),
    ]);
    expect(results).toEqual([
      "c5893e1b-1234-4000-8000-000000000002",
      "c5893e1b-1234-4000-8000-000000000002",
      "c5893e1b-1234-4000-8000-000000000002",
    ]);
    expect(resolveIdOrSlug).toHaveBeenCalledTimes(1);
    expect(get).not.toHaveBeenCalled();
  });
});

describe("getWritableDb migration memoization", () => {
  beforeEach(() => {
    clearDbHandleCache();
  });

  it("runs migrations once per namespace rather than on every writable-db call", async () => {
    const pglite = new PGlite();
    let sqlCalls = 0;
    const rawQuery = pglite.query.bind(pglite);
    const wrapped = Object.assign(
      Object.create(pglite) as PGlite,
      {
        query: (...args: Parameters<typeof rawQuery>) => {
          sqlCalls++;
          return rawQuery(...args);
        },
      },
    );
    const kysely = new Kysely<DB>({
      dialect: new PGliteDialect(wrapped),
    });
    const createNamespace = vi.fn(async () => kysely);
    const s = { relationalDb: { createNamespace } } as unknown as GraphSubgraph;
    try {
      await getWritableDb(s, "drive-mig-test");
      const afterFirst = sqlCalls;
      expect(afterFirst).toBeGreaterThan(0);

      await getWritableDb(s, "drive-mig-test");
      await getWritableDb(s, "drive-mig-test");
      expect(sqlCalls).toBe(afterFirst);
    } finally {
      await kysely.destroy();
    }
  });
});

describe("getDb handle identity", () => {
  beforeEach(() => {
    clearDbHandleCache();
  });

  function fakeSubgraph() {
    const queryNamespace = vi.fn((ns: string) => ({
      __ns: ns,
      selectFrom: vi.fn(),
    }));
    return {
      subgraph: { relationalDb: { queryNamespace } } as unknown as GraphSubgraph,
      queryNamespace,
    };
  }

  it("returns the same handle for the same drive", () => {
    const { subgraph: s } = fakeSubgraph();
    const a = getDb(s, "drive-1");
    const b = getDb(s, "drive-1");
    // Identity matters: embedding-store caches its matrix in a WeakMap keyed
    // on this object. A fresh handle per call silently disables that cache.
    expect(a).toBe(b);
  });

  it("builds the namespaced handle once per drive", () => {
    const { subgraph: s, queryNamespace } = fakeSubgraph();
    for (let i = 0; i < 5; i++) getDb(s, "drive-1");
    expect(queryNamespace).toHaveBeenCalledTimes(1);
  });

  it("keeps drives on separate handles", () => {
    const { subgraph: s } = fakeSubgraph();
    expect(getDb(s, "drive-1")).not.toBe(getDb(s, "drive-2"));
  });

  it("does not serve one relational db's handle to another", () => {
    const a = fakeSubgraph();
    const b = fakeSubgraph();
    expect(getDb(a.subgraph, "drive-1")).not.toBe(getDb(b.subgraph, "drive-1"));
  });
});

describe("readerOf", () => {
  const read = { get: vi.fn() };
  const facade = { get: vi.fn() };

  it("reads through the read half where the host has one", () => {
    const subgraph = { readClient: read, reactorClient: facade } as unknown as GraphSubgraph;
    expect(readerOf(subgraph)).toBe(read);
  });

  // A host older than the read/write split passes only the facade.
  it("falls back to the facade on a host without a read half", () => {
    const subgraph = { reactorClient: facade } as unknown as GraphSubgraph;
    expect(readerOf(subgraph)).toBe(facade);
  });

  it("refuses a subgraph with no client at all", () => {
    expect(() => readerOf({} as unknown as GraphSubgraph)).toThrow(/no reactor client/);
  });
});
