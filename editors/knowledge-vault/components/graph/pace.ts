/*
 * Keeps the graph moving smoothly on a weak phone. While frames follow each
 * other too slowly it is drawn with less detail, step by step; once it rests,
 * in full again. A device that is fast enough never sees a difference.
 */

/** 0: everything. 1: one pixel per CSS pixel. 2: without the links too, but for the highlighted ones. */
export type Detail = 0 | 1 | 2;

const LEAST: Detail = 2;
/** At the least detail a link of this opacity or less is left out; highlighted ones have 0.9. */
export const FAINT = 0.6;
/** Frames further apart than this, in ms, are slow: under 40 a second. */
const SLOW_MS = 25;
/** So many frames are looked at before anything changes. */
const FRAMES = 6;
/** The graph rests when nothing was drawn for this long. */
const REST_MS = 180;
/** After this long a slow device is given another try with more detail. */
const RETRY_MS = 20_000;
/** Less detail has to bring at least this, or it isn't the drawing that is slow. */
const GAIN = 0.85;
/** Then it is left alone for this long (a phone that saves power, a busy page). */
const LEAVE_MS = 60_000;

const middle = (values: number[]): number =>
  [...values].sort((a, b) => a - b)[values.length >> 1];

export type Pace = {
  /** A frame is about to be drawn: with how much detail. */
  drawing: (time: number) => Detail;
  /** Nothing to draw in this frame. True, once, when the graph should be drawn again in full. */
  idle: (time: number) => boolean;
};

export function graphPace(): Pace {
  let detail: Detail = 0;
  /** What the last movement ended with; the next one starts from it. */
  let kept: Detail = 0;
  let last = 0;
  let resting = true;
  /** Whether the frame before this one was drawn: only then their distance says something. */
  let follows = false;
  let gaps: number[] = [];
  let changedAt = -Infinity;
  let leftUntil = -Infinity;
  /** How far frames were apart in full detail. */
  let full = 0;

  const change = (to: Detail, time: number) => {
    detail = to;
    kept = to;
    changedAt = time;
    gaps = [];
    // The frame that changes it costs more than the ones after it.
    follows = false;
  };

  return {
    drawing(time) {
      if (resting) {
        resting = false;
        gaps = [];
        if (kept > 0 && time - changedAt > RETRY_MS)
          change((kept - 1) as Detail, time);
        detail = kept;
      } else if (follows) gaps.push(time - last);
      follows = true;
      last = time;
      if (gaps.length < FRAMES) return detail;
      const gap = middle(gaps);
      gaps = [];
      if (detail === 0) full = gap;
      if (detail === LEAST) {
        if (gap > SLOW_MS && full > 0 && gap > full * GAIN) {
          leftUntil = time + LEAVE_MS;
          change(0, time);
        }
      } else if (gap > SLOW_MS && time >= leftUntil)
        change((detail + 1) as Detail, time);
      return detail;
    },
    idle(time) {
      follows = false;
      if (resting || time - last < REST_MS) return false;
      resting = true;
      const again = detail > 0;
      detail = 0;
      return again;
    },
  };
}
