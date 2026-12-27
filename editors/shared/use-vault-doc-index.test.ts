import { afterEach, describe, expect, it, vi } from "vitest";
import {
  announceVaultRemoteChange,
  type VaultRemoteChange,
} from "./vault-live.js";
import { createVaultDocIndexRemoteListener } from "./use-vault-doc-index.js";

describe("createVaultDocIndexRemoteListener", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("defers doc-index invalidation while hidden and flushes once on visibilitychange", () => {
    vi.useFakeTimers();
    const docListeners: Record<string, Array<() => void>> = {};
    const doc = {
      visibilityState: "hidden" as "hidden" | "visible",
      addEventListener: (t: string, fn: () => void) => {
        (docListeners[t] ??= []).push(fn);
      },
      removeEventListener: (t: string, fn: () => void) => {
        const list = docListeners[t];
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
    };
    const winListeners: Record<string, Array<(e: Event) => void>> = {};
    const win = {
      addEventListener: (t: string, fn: (e: Event) => void) => {
        (winListeners[t] ??= []).push(fn);
      },
      removeEventListener: (t: string, fn: (e: Event) => void) => {
        const list = winListeners[t];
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

    const invalidate = vi.fn();
    const stop = createVaultDocIndexRemoteListener(invalidate);
    try {
      const change: VaultRemoteChange = {
        driveId: "drive-1",
        type: "UPDATED",
        documents: [{ id: "n1", documentType: "bai/knowledge-note" }],
        structural: false,
        at: Date.now(),
      };
      announceVaultRemoteChange(change);
      announceVaultRemoteChange(change);
      vi.advanceTimersByTime(10_000);
      expect(invalidate).not.toHaveBeenCalled();

      doc.visibilityState = "visible";
      for (const fn of docListeners.visibilitychange ?? []) fn();
      expect(invalidate).toHaveBeenCalledTimes(1);
      expect(invalidate).toHaveBeenCalledWith("drive-1");
    } finally {
      stop();
    }
  });
});
