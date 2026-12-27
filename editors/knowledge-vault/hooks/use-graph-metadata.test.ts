import { afterEach, describe, expect, it, vi } from "vitest";
import {
  announceVaultRemoteChange,
  type VaultRemoteChange,
} from "../../shared/vault-live.js";
import {
  attachSharedRefresh,
  clearGraphSnapshotCache,
  getGeneration,
  loadGraphSnapshot,
  projectionAffected,
  subscribeGeneration,
} from "./use-graph-metadata.js";

describe("projectionAffected", () => {
  const base = { structural: false, documents: [] };

  it("is true for a structural change", () => {
    expect(projectionAffected({ ...base, structural: true })).toBe(true);
  });

  it("is true for every type the projection indexes", () => {
    for (const documentType of [
      "bai/knowledge-note",
      "bai/moc",
      "bai/tension",
      "bai/observation",
      "bai/research-claim",
    ]) {
      expect(projectionAffected({ ...base, documents: [{ documentType }] })).toBe(true);
    }
  });

  it("is true for an unknown type, which may be a projected one", () => {
    expect(projectionAffected({ ...base, documents: [{ documentType: null }] })).toBe(
      true,
    );
  });

  it("is false for types the projection does not index", () => {
    expect(
      projectionAffected({
        ...base,
        documents: [
          { documentType: "bai/source" },
          { documentType: "powerhouse/scopeofwork" },
        ],
      }),
    ).toBe(false);
  });
});

describe("attachSharedRefresh", () => {
  const detachers: Array<() => void> = [];

  afterEach(() => {
    while (detachers.length > 0) detachers.pop()?.();
    vi.useRealTimers();
  });

  function attach(driveId = "d1") {
    const detach = attachSharedRefresh(driveId);
    detachers.push(detach);
    return detach;
  }

  it("bumps the generation ONCE per poll however many consumers are attached", () => {
    vi.useFakeTimers();
    const bumps = vi.fn();
    const off = subscribeGeneration(bumps);
    try {
      // The three real consumers: useKnowledgeNotes, ...Mocs, ...Tensions.
      attach();
      attach();
      attach();
      vi.advanceTimersByTime(60_000);
      expect(bumps).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(60_000);
      expect(bumps).toHaveBeenCalledTimes(2);
    } finally {
      off();
    }
  });

  it("advances the generation counter so consumers refetch", () => {
    vi.useFakeTimers();
    const before = getGeneration();
    attach();
    vi.advanceTimersByTime(60_000);
    expect(getGeneration()).toBe(before + 1);
  });

  it("keeps polling while any consumer remains", () => {
    vi.useFakeTimers();
    const bumps = vi.fn();
    const off = subscribeGeneration(bumps);
    try {
      const first = attach();
      attach();
      first();
      vi.advanceTimersByTime(60_000);
      expect(bumps).toHaveBeenCalledTimes(1);
    } finally {
      off();
    }
  });

  it("stops polling once the last consumer detaches", () => {
    vi.useFakeTimers();
    const bumps = vi.fn();
    const off = subscribeGeneration(bumps);
    try {
      const a = attach();
      const b = attach();
      a();
      b();
      vi.advanceTimersByTime(180_000);
      expect(bumps).not.toHaveBeenCalled();
    } finally {
      off();
    }
  });

  it("does not notify a listener that unsubscribed", () => {
    vi.useFakeTimers();
    const bumps = vi.fn();
    subscribeGeneration(bumps)();
    attach();
    vi.advanceTimersByTime(60_000);
    expect(bumps).not.toHaveBeenCalled();
  });

  it("defers remote-change refreshes while the tab is hidden and catches up on visibilitychange", () => {
    vi.useFakeTimers();
    const listeners: Record<string, Array<() => void>> = {};
    const doc = {
      visibilityState: "hidden" as "hidden" | "visible",
      addEventListener: (type: string, fn: () => void) => {
        (listeners[type] ??= []).push(fn);
      },
      removeEventListener: (type: string, fn: () => void) => {
        const list = listeners[type];
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
    };
    const winListeners: Record<string, Array<(e: Event) => void>> = {};
    const win = {
      addEventListener: (type: string, fn: (e: Event) => void) => {
        (winListeners[type] ??= []).push(fn);
      },
      removeEventListener: (type: string, fn: (e: Event) => void) => {
        const list = winListeners[type];
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
      dispatchEvent: (e: Event) => {
        for (const fn of winListeners[e.type] ?? []) fn(e);
        return true;
      },
    };
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", win);

    const bumps = vi.fn();
    const off = subscribeGeneration(bumps);
    const detach = attach("d1");
    try {
      const change: VaultRemoteChange = {
        driveId: "d1",
        type: "UPDATED",
        documents: [{ id: "n1", documentType: "bai/knowledge-note" }],
        structural: false,
        at: Date.now(),
      };
      announceVaultRemoteChange(change);
      announceVaultRemoteChange(change);
      vi.advanceTimersByTime(5_000);
      expect(bumps).not.toHaveBeenCalled();

      doc.visibilityState = "visible";
      for (const fn of listeners.visibilitychange ?? []) fn();
      expect(bumps).toHaveBeenCalledTimes(1);
    } finally {
      detach();
      off();
      vi.unstubAllGlobals();
    }
  });
});

describe("loadGraphSnapshot generation cache", () => {
  afterEach(() => {
    clearGraphSnapshotCache();
  });

  it("reuses the cached snapshot at the same generation and refetches when generation advances", async () => {
    const fetcher = vi.fn(async () => ({
      graph: { nodes: [], edges: [] },
      allNodes: [],
      error: null,
    }));

    // Multiple mounts / view switches at generation 10 make only 1 fetch.
    await loadGraphSnapshot("drive-a", 10, fetcher);
    await loadGraphSnapshot("drive-a", 10, fetcher);
    await loadGraphSnapshot("drive-a", 10, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);

    // Next generation triggers 1 fresh fetch.
    await loadGraphSnapshot("drive-a", 11, fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("asks again after a moment where nobody tells the page of changes, and never passes off an older answer", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const answers: Array<() => void> = [];
      const fetcher = vi.fn(
        () =>
          new Promise<Awaited<ReturnType<typeof loadGraphSnapshot>>>((resolve) =>
            answers.push(() => resolve({ graph: { nodes: [], edges: [] }, allNodes: [], error: null })),
          ),
      );
      const before = loadGraphSnapshot("drive-a", 20, fetcher);
      const after = loadGraphSnapshot("drive-a", 21, fetcher);
      expect(fetcher).toHaveBeenCalledTimes(2);
      answers[1]();
      await after;
      answers[0]();
      await before;
      await loadGraphSnapshot("drive-a", 21, fetcher);
      expect(fetcher).toHaveBeenCalledTimes(2);

      vi.setSystemTime(Date.now() + 10_000);
      void loadGraphSnapshot("drive-a", 21, fetcher);
      expect(fetcher).toHaveBeenCalledTimes(3);
    } finally {
      vi.useRealTimers();
    }
  });
});
