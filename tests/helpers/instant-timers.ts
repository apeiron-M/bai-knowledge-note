import { afterEach, beforeEach, vi } from "vitest";

/**
 * For a test file whose code sleeps between attempts, such as the write path's
 * read-back, which backs off for 1.55 s before it reports "unconfirmed".
 * `setTimeout` is faked and moves on to the next timer by itself, so every
 * wait still happens, in order, and costs no real time.
 */
export function installInstantTimers(): void {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.setTimerTickMode("nextTimerAsync");
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}
