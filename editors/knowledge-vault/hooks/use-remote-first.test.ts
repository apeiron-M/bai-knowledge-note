import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isVaultLive,
  LIVE_EVENT_TTL_MS,
  setVaultLive,
} from "../../shared/vault-live.js";
import { createLivePushController } from "./use-remote-first.js";

describe("createLivePushController", () => {
  afterEach(() => {
    setVaultLive(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("renews vault liveness on received keepAlive pongs so quiet vaults stay on safety-net cadence", () => {
    vi.useFakeTimers();
    const ctrl = createLivePushController({
      revalidate: vi.fn(),
      hydrate: vi.fn(),
    });
    try {
      ctrl.onPong(false); // client-sent pong (not from server) does not vouch
      expect(isVaultLive()).toBe(false);

      ctrl.onPong(true);
      expect(isVaultLive()).toBe(true);

      // KeepAlive pings every 30s keep the socket live across a 5-minute idle period.
      for (let i = 0; i < 10; i++) {
        vi.advanceTimersByTime(30_000);
        ctrl.onPong(true);
        expect(isVaultLive()).toBe(true);
      }

      // If pongs stop arriving, liveness still expires after LIVE_EVENT_TTL_MS.
      vi.advanceTimersByTime(LIVE_EVENT_TTL_MS + 1);
      expect(isVaultLive()).toBe(false);
    } finally {
      ctrl.stop();
    }
  });

  it("defers push-triggered revalidation and hydration while hidden and flushes once visible", () => {
    const listeners: Record<string, Array<() => void>> = {};
    const doc = {
      visibilityState: "hidden" as "hidden" | "visible",
      addEventListener: (t: string, fn: () => void) => {
        (listeners[t] ??= []).push(fn);
      },
      removeEventListener: (t: string, fn: () => void) => {
        const list = listeners[t];
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
    };
    vi.stubGlobal("document", doc);

    const revalidate = vi.fn();
    const hydrate = vi.fn();
    const ctrl = createLivePushController({ revalidate, hydrate });
    try {
      ctrl.revalidate("doc-1");
      ctrl.revalidate("doc-1");
      ctrl.revalidate("doc-2");
      ctrl.hydrate();
      ctrl.hydrate();
      expect(revalidate).not.toHaveBeenCalled();
      expect(hydrate).not.toHaveBeenCalled();

      doc.visibilityState = "visible";
      for (const fn of listeners.visibilitychange ?? []) fn();
      expect(revalidate).toHaveBeenCalledTimes(2);
      expect(revalidate).toHaveBeenCalledWith("doc-1");
      expect(revalidate).toHaveBeenCalledWith("doc-2");
      expect(hydrate).toHaveBeenCalledTimes(1);
    } finally {
      ctrl.stop();
    }
  });
});
