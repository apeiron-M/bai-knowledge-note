import { afterEach, describe, expect, it, vi } from "vitest";
import { VaultApiFailure } from "../lib/vault-api.js";
import {
  convertProblem,
  createConvertHealthPoller,
  type ConvertHealth,
} from "./use-convert-health.js";

const health = (over: Partial<ConvertHealth>): ConvertHealth => ({
  configured: true,
  ok: true,
  ready: true,
  backend: "docling.rs",
  formats: ["pdf"],
  missing: [],
  ...over,
});

describe("convertProblem", () => {
  it("is null when a configured service answered", () => {
    expect(convertProblem(health({}), null)).toBeNull();
  });

  it("is null when the service answered without its models: other formats still convert", () => {
    expect(convertProblem(health({ ready: false, missing: ["layout_heron.onnx"] }), null)).toBeNull();
  });

  it("says unconfigured when no service is configured", () => {
    expect(convertProblem(health({ configured: false, ok: false }), null)).toBe("unconfigured");
  });

  it("says converter-down when the configured service did not answer", () => {
    expect(convertProblem(health({ ok: false }), null)).toBe("converter-down");
  });

  it("says signed-out when the Switchboard refused an anonymous caller", () => {
    const refused = new VaultApiFailure(401, "UNAUTHENTICATED", "A verified bearer is required");
    expect(convertProblem(null, refused)).toBe("signed-out");
  });

  it("says no-answer when the Switchboard could not be asked", () => {
    const down = new VaultApiFailure(0, "UNREACHABLE", "Could not reach the vault: fetch failed");
    expect(convertProblem(null, down)).toBe("no-answer");
    expect(convertProblem(null, new VaultApiFailure(404, "UNKNOWN", "not found"))).toBe("no-answer");
    expect(convertProblem(null, new Error("boom"))).toBe("no-answer");
  });
});

describe("createConvertHealthPoller", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shares one fetch across multiple subscribers and remounts once healthy", async () => {
    const fetchHealth = vi.fn(async () => health({}));
    const poller = createConvertHealthPoller(fetchHealth);

    const off1 = poller.subscribe(() => {});
    const off2 = poller.subscribe(() => {});
    await Promise.resolve();
    expect(fetchHealth).toHaveBeenCalledTimes(1);
    off1();
    off2();

    // Remounting reuses the settled healthy snapshot with 0 extra fetches.
    const off3 = poller.subscribe(() => {});
    await Promise.resolve();
    expect(fetchHealth).toHaveBeenCalledTimes(1);
    off3();
  });

  it("stops retrying immediately on 401 signed-out", async () => {
    vi.useFakeTimers();
    const fetchHealth = vi.fn(async () => {
      throw new VaultApiFailure(401, "UNAUTHENTICATED", "Sign in required");
    });
    const poller = createConvertHealthPoller(fetchHealth);
    const off = poller.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchHealth).toHaveBeenCalledTimes(1);
    expect(poller.getSnapshot().checking).toBe(false);
    off();
  });

  it("backs off exponentially instead of polling 40 times at 3s, and pauses while hidden", async () => {
    vi.useFakeTimers();
    const listeners: Record<string, Array<() => void>> = {};
    const doc = {
      visibilityState: "visible" as "visible" | "hidden",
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

    const fetchHealth = vi.fn(async () =>
      health({ configured: false, ok: false, ready: false }),
    );
    const poller = createConvertHealthPoller(fetchHealth);
    const off = poller.subscribe(() => {});

    // Over 2 minutes visible: 1 initial + 3s + 6s + 12s + 24s + 30s + 30s = 7 calls (was 40).
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchHealth.mock.calls.length).toBeLessThanOrEqual(8);

    // Hide the tab before the next retry fires: 0 further calls while hidden.
    const beforeHide = fetchHealth.mock.calls.length;
    doc.visibilityState = "hidden";
    await vi.advanceTimersByTimeAsync(120_000);
    // At most the 1 already-scheduled timer may fire before seeing hidden, then 0 more.
    const duringHide = fetchHealth.mock.calls.length;
    expect(duringHide - beforeHide).toBeLessThanOrEqual(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchHealth.mock.calls.length).toBe(duringHide);

    // Returning to visible resumes checking.
    doc.visibilityState = "visible";
    for (const fn of listeners.visibilitychange ?? []) fn();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchHealth.mock.calls.length).toBe(duringHide + 1);
    off();
  });

  it("asks again on a new mount when the converter never got ready, or was asked long ago", async () => {
    vi.useFakeTimers();
    let ok = false;
    const fetchHealth = vi.fn(async () => health({ configured: ok, ok, ready: ok }));
    const poller = createConvertHealthPoller(fetchHealth);
    let off = poller.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    off();
    const asked = fetchHealth.mock.calls.length;
    ok = true;
    off = poller.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchHealth).toHaveBeenCalledTimes(asked + 1);
    expect(poller.getSnapshot().health?.ok).toBe(true);
    off();
    await vi.advanceTimersByTimeAsync(6 * 60_000);
    off = poller.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchHealth).toHaveBeenCalledTimes(asked + 2);
    off();
  });
});
