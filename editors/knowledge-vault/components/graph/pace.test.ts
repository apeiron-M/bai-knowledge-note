import { describe, expect, it } from "vitest";
import { graphPace, type Detail, type Pace } from "./pace.js";

/** Draws frames as far apart as `gap` says for the detail they have. Returns the time and the details seen. */
function run(
  pace: Pace,
  from: number,
  frames: number,
  gap: (d: Detail) => number,
) {
  const seen: Detail[] = [];
  let t = from;
  for (let i = 0; i < frames; i++) {
    const d = pace.drawing(t);
    seen.push(d);
    t += gap(d);
  }
  return { t, seen, end: seen[seen.length - 1] };
}
function rest(pace: Pace, from: number, ms = 400) {
  let again = 0;
  for (let t = from; t < from + ms; t += 16) if (pace.idle(t)) again++;
  return again;
}

describe("graphPace", () => {
  it("draws everything where it is fast", () => {
    const pace = graphPace();
    const { seen, t } = run(pace, 0, 200, () => 17);
    expect(new Set(seen)).toEqual(new Set([0]));
    expect(rest(pace, t)).toBe(0);
  });

  it("doesn't mind a single slow frame", () => {
    const pace = graphPace();
    let i = 0;
    const { seen } = run(pace, 0, 100, () => (++i % 6 === 0 ? 120 : 17));
    expect(new Set(seen)).toEqual(new Set([0]));
  });

  it("takes only as much detail away as it needs, and gives it back at rest", () => {
    const pace = graphPace();
    const { t, end } = run(pace, 0, 60, (d) => [45, 18, 17][d]);
    expect(end).toBe(1);
    expect(rest(pace, t)).toBe(1);
  });

  it("leaves the links out where that isn't enough", () => {
    const pace = graphPace();
    expect(run(pace, 0, 60, (d) => [45, 35, 18][d]).end).toBe(2);
  });

  it("does that at once where it crawls", () => {
    const { seen } = run(graphPace(), 0, 20, (d) => [130, 110, 30][d]);
    expect(seen.indexOf(2)).toBe(6);
    expect(seen).not.toContain(1);
  });

  it("isn't put off by a busy moment", () => {
    const pace = graphPace();
    let i = 0;
    // Frames 10 to 20 are as slow as before, for another reason.
    const { end } = run(pace, 0, 100, (d) =>
      ++i > 10 && i < 20 ? 130 : [130, 110, 30][d],
    );
    expect(end).toBe(2);
  });

  it("starts the next movement with what the last one needed, and tries more after a while", () => {
    const pace = graphPace();
    const slow = (d: Detail) => [45, 18, 17][d];
    const { t } = run(pace, 0, 60, slow);
    rest(pace, t);
    const next = run(pace, t + 400, 10, slow);
    expect(new Set(next.seen)).toEqual(new Set([1]));
    rest(pace, next.t);
    expect(run(pace, next.t + 70_000, 3, slow).end).toBe(0);
  });

  it("keeps everything where less detail doesn't help", () => {
    const pace = graphPace();
    // A phone that saves power shows 30 frames a second, whatever is drawn.
    const { t, end } = run(pace, 0, 60, () => 33);
    expect(end).toBe(0);
    expect(new Set(run(pace, t, 1000, () => 33).seen)).toEqual(new Set([0]));
  });

  it("doesn't take a finger that waits for slow frames", () => {
    const pace = graphPace();
    let t = 0;
    for (let i = 0; i < 40; i++) {
      expect(pace.drawing(t)).toBe(0);
      pace.idle(t + 16);
      pace.idle(t + 32);
      t += 48;
    }
  });
});
