import type { Point } from "./model.js";
import type { RenderView } from "./renderer.js";

/*
 * Fingers on the graph, as on a map:
 * - one finger moves the graph, wherever it starts, and lets it glide on;
 * - two fingers zoom around the point between them and move it as well;
 * - a tap chooses a node, or nothing; two taps zoom in, and a second tap that
 *   stays down zooms by moving down or up; one tap with two fingers zooms out;
 * - a finger that rests on a node picks it up, and then moves the node.
 *
 * No DOM and no clock of its own: the caller passes screen points and times in
 * ms, and calls `step` once a frame. A mouse has its own handlers (GraphView).
 */

/** Movement up to here is a finger's tremble, in pixels. */
const SLOP = 8;
/** A finger that rests this long on a node picks it up. */
const HOLD_MS = 400;
/** The second tap starts within this time of the first, and this near to it. */
const DOUBLE_MS = 280;
const DOUBLE_NEAR = 44;
/** Two fingers that leave again within this time have tapped. */
const TWO_TAP_MS = 260;
/** What two taps zoom by. */
const TAP_ZOOM = 2;
/** With the second tap held: pixels for a zoom of e. */
const PULL_PER_E = 140;
/** Two fingers closer than this count as this far apart, or their zoom jumps. */
const MIN_SPREAD = 24;
/** How fast a glide slows down: ms until it has 1/e of its speed. */
const GLIDE_MS = 325;
/** Only what a finger did this shortly before it left gives the glide its speed. */
const SPEED_MS = 90;
/** Glides start and end at these speeds, in pixels per ms. */
const GLIDE_FROM = 0.12;
const GLIDE_TO = 0.02;
const GLIDE_MAX = 4;
/** How long a zoom by taps, or a move of our own, takes. */
const MOVE_MS = 260;

export type Box = { minX: number; minY: number; maxX: number; maxY: number };

export type TouchHost = {
  view: () => RenderView;
  /** The fingers have moved the graph. */
  setView: (view: RenderView) => void;
  /** The smallest and the largest scale. Asked when a gesture starts. */
  limits: () => { min: number; max: number };
  /** What the nodes take up, in the graph's own units. Asked when a gesture starts. */
  bounds: () => Box | null;
  size: () => { width: number; height: number };
  /** The node a finger on this point means. */
  nodeAt: (at: Point) => string | null;
  onTap: (id: string | null, at: Point) => void;
  /** A finger rested on a node: whether it holds it now. Then onDrag, and onDrop at the end. */
  onGrab: (id: string, at: Point) => boolean;
  onDrag: (at: Point) => void;
  onDrop: () => void;
  /** The reader wants no motion: no glide, and zooms happen at once. */
  calm: () => boolean;
};

export type GraphTouch = {
  down: (id: number, at: Point, time: number) => void;
  move: (id: number, at: Point, time: number) => void;
  up: (id: number, at: Point, time: number) => void;
  /** The browser took this finger away: whatever it did ends without a tap. */
  cancel: (id: number) => void;
  step: (time: number) => void;
  /** Move the graph by this many pixels, smoothly. */
  shift: (dx: number, dy: number) => void;
  /** Something else moves the view now: no glide goes on. */
  halt: () => void;
  /** Whether a finger is down. */
  isDown: () => boolean;
};

/** The view with its scale changed to `scale` and the point `at` kept in place. */
export function zoomAt(view: RenderView, scale: number, at: Point): RenderView {
  const by = scale / view.scale;
  return {
    scale,
    x: at.x - (at.x - view.x) * by,
    y: at.y - (at.y - view.y) * by,
  };
}

/** The view, moved back as far as it takes to leave a part of the graph on the screen. */
export function keepInView(
  view: RenderView,
  box: Box | null,
  width: number,
  height: number,
): RenderView {
  if (!box) return view;
  const rest = Math.min(width, height) / 4;
  const within = (v: number, min: number, max: number, size: number) =>
    Math.max(
      rest - max * view.scale,
      Math.min(size - rest - min * view.scale, v),
    );
  const x = within(view.x, box.minX, box.maxX, width);
  const y = within(view.y, box.minY, box.maxY, height);
  return x === view.x && y === view.y ? view : { ...view, x, y };
}

const between = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

type Press = {
  finger: number;
  at: Point;
  time: number;
  /** The second of two taps. */
  second: boolean;
  /** It stopped a glide: that is all it does. */
  halted: boolean;
  /** Rested long enough to pick up a node, and there was none. */
  rested: boolean;
};

type Doing =
  | { kind: "nothing" }
  | { kind: "press"; press: Press }
  | { kind: "pan"; finger: number; trail: { at: Point; time: number }[] }
  /** The second tap stays down and pulls. */
  | { kind: "pull"; finger: number; around: Point; y: number }
  | {
      kind: "pinch";
      fingers: [number, number];
      time: number;
      from: [Point, Point];
      moved: boolean;
    }
  | { kind: "node"; finger: number }
  /** Two fingers have tapped, and one is still down: it does nothing more. */
  | { kind: "done" };

type Motion =
  | { kind: "glide"; vx: number; vy: number; last: number | null }
  | { kind: "zoom"; to: number; from: number; at: Point; start: number | null }
  | {
      kind: "shift";
      dx: number;
      dy: number;
      done: number;
      start: number | null;
    };

export function graphTouch(host: TouchHost): GraphTouch {
  const fingers = new Map<number, Point>();
  let doing: Doing = { kind: "nothing" };
  let motion: Motion | null = null;
  /** A tap that waits: a second one may make it a zoom. */
  let waiting: { id: string | null; at: Point; time: number } | null = null;
  let limits = { min: 0.1, max: 4 };
  let box: Box | null = null;

  const measure = () => {
    limits = host.limits();
    box = host.bounds();
  };
  /** Whether the view went where it should; at an edge it doesn't. */
  const go = (view: RenderView): boolean => {
    const { width, height } = host.size();
    const kept = keepInView(view, box, width, height);
    host.setView(kept);
    return kept === view;
  };
  const inLimits = (scale: number) =>
    Math.max(limits.min, Math.min(limits.max, scale));
  const zoomBy = (factor: number, at: Point) => {
    const from = host.view().scale;
    const to = inLimits(from * factor);
    if (host.calm()) go(zoomAt(host.view(), to, at));
    else motion = { kind: "zoom", from, to, at, start: null };
  };
  const sayTap = () => {
    if (!waiting) return;
    const { id, at } = waiting;
    waiting = null;
    host.onTap(id, at);
  };
  const pan = (finger: number, at: Point, time: number) => {
    doing = { kind: "pan", finger, trail: [{ at, time }] };
  };

  /**
   * Whether the finger has now rested long enough and picked up a node. Asked
   * once a frame, and when it moves: a slow phone may have had no frame since.
   */
  const grabs = (press: Press, time: number): boolean => {
    if (press.second || press.halted || press.rested) return false;
    if (time - press.time < HOLD_MS) return false;
    press.rested = true;
    const id = host.nodeAt(press.at);
    if (id === null || !host.onGrab(id, press.at)) return false;
    doing = { kind: "node", finger: press.finger };
    return true;
  };

  function down(id: number, at: Point, time: number) {
    if (doing.kind === "node" || fingers.size >= 2) return;
    const halted = motion?.kind === "glide";
    motion = null;
    fingers.set(id, at);
    if (fingers.size === 1) {
      measure();
      const second =
        waiting !== null &&
        time - waiting.time <= DOUBLE_MS &&
        apart(waiting.at, at) <= DOUBLE_NEAR;
      if (second) waiting = null;
      else sayTap();
      doing = {
        kind: "press",
        press: { finger: id, at, time, second, halted, rested: false },
      };
      return;
    }
    const [a, b] = [...fingers.keys()];
    doing = {
      kind: "pinch",
      fingers: [a, b],
      time: doing.kind === "press" ? doing.press.time : -Infinity,
      from: [fingers.get(a)!, at],
      moved: false,
    };
  }

  function move(id: number, at: Point, time: number) {
    const was = fingers.get(id);
    if (!was) return;
    fingers.set(id, at);
    switch (doing.kind) {
      case "press": {
        const { press } = doing;
        if (grabs(press, time)) {
          host.onDrag(at);
          return;
        }
        if (apart(press.at, at) <= SLOP) return;
        // From here on, not from where it was put down: nothing jumps.
        if (press.second)
          doing = { kind: "pull", finger: id, around: press.at, y: at.y };
        else pan(id, at, time);
        return;
      }
      case "pan": {
        const { trail } = doing;
        trail.push({ at, time });
        while (trail.length > 2 && time - trail[0].time > SPEED_MS)
          trail.shift();
        const v = host.view();
        go({ ...v, x: v.x + at.x - was.x, y: v.y + at.y - was.y });
        return;
      }
      case "pull": {
        const v = host.view();
        const factor = Math.exp((at.y - doing.y) / PULL_PER_E);
        doing.y = at.y;
        go(zoomAt(v, inLimits(v.scale * factor), doing.around));
        return;
      }
      case "pinch": {
        const [a, b] = doing.fingers;
        const other = fingers.get(id === a ? b : a)!;
        if (!doing.moved) {
          const [fa, fb] = doing.from;
          if (
            apart(fa, fingers.get(a)!) <= SLOP &&
            apart(fb, fingers.get(b)!) <= SLOP
          )
            return;
          doing.moved = true;
          return;
        }
        const v = host.view();
        const middle = between(was, other);
        const next = between(at, other);
        const factor =
          Math.max(MIN_SPREAD, apart(at, other)) /
          Math.max(MIN_SPREAD, apart(was, other));
        const zoomed = zoomAt(v, inLimits(v.scale * factor), middle);
        go({
          ...zoomed,
          x: zoomed.x + next.x - middle.x,
          y: zoomed.y + next.y - middle.y,
        });
        return;
      }
      case "node":
        host.onDrag(at);
    }
  }

  function up(id: number, at: Point, time: number) {
    const was = fingers.get(id);
    if (!was) return;
    fingers.delete(id);
    const did = doing;
    doing = { kind: "nothing" };
    switch (did.kind) {
      case "press": {
        const { press } = did;
        if (press.second) zoomBy(TAP_ZOOM, press.at);
        else if (!press.halted && !press.rested)
          waiting = { id: host.nodeAt(press.at), at: press.at, time };
        return;
      }
      case "pan": {
        const trail = did.trail.filter((p) => time - p.time <= SPEED_MS);
        const first = trail[0];
        const last = trail[trail.length - 1];
        if (!first || last.time <= first.time || host.calm()) return;
        const ms = Math.max(last.time - first.time, 8);
        let vx = (last.at.x - first.at.x) / ms;
        let vy = (last.at.y - first.at.y) / ms;
        const speed = Math.hypot(vx, vy);
        if (speed < GLIDE_FROM) return;
        const slower = Math.min(1, GLIDE_MAX / speed);
        vx *= slower;
        vy *= slower;
        motion = { kind: "glide", vx, vy, last: null };
        return;
      }
      case "pinch": {
        const rest = did.fingers[0] === id ? did.fingers[1] : did.fingers[0];
        if (!did.moved && time - did.time <= TWO_TAP_MS) {
          zoomBy(1 / TAP_ZOOM, between(at, fingers.get(rest)!));
          doing = { kind: "done" };
        } else pan(rest, fingers.get(rest)!, time);
        return;
      }
      case "node":
        host.onDrop();
    }
  }

  function cancel(id: number) {
    if (!fingers.delete(id)) return;
    if (doing.kind === "node") host.onDrop();
    // The other finger of two goes on by itself when it moves.
    const [rest] = fingers;
    if (rest) pan(rest[0], rest[1], 0);
    else doing = { kind: "nothing" };
  }

  function step(time: number) {
    if (waiting && time - waiting.time > DOUBLE_MS) sayTap();
    if (doing.kind === "press") grabs(doing.press, time);
    if (!motion) return;
    if (motion.kind === "glide") {
      const ms = motion.last === null ? 16 : Math.min(64, time - motion.last);
      motion.last = time;
      const v = host.view();
      const free = go({
        ...v,
        x: v.x + motion.vx * ms,
        y: v.y + motion.vy * ms,
      });
      const slower = Math.exp(-ms / GLIDE_MS);
      motion.vx *= slower;
      motion.vy *= slower;
      if (!free || Math.hypot(motion.vx, motion.vy) < GLIDE_TO) motion = null;
      return;
    }
    motion.start ??= time - 16;
    const part = Math.min(1, (time - motion.start) / MOVE_MS);
    const eased = 1 - (1 - part) ** 3;
    const v = host.view();
    if (motion.kind === "zoom") {
      const scale = motion.from * (motion.to / motion.from) ** eased;
      go(zoomAt(v, scale, motion.at));
    } else {
      const by = eased - motion.done;
      motion.done = eased;
      host.setView({ ...v, x: v.x + motion.dx * by, y: v.y + motion.dy * by });
    }
    if (part >= 1) motion = null;
  }

  return {
    down,
    move,
    up,
    cancel,
    step,
    shift(dx, dy) {
      if (host.calm()) {
        const v = host.view();
        host.setView({ ...v, x: v.x + dx, y: v.y + dy });
      } else motion = { kind: "shift", dx, dy, done: 0, start: null };
    },
    halt() {
      motion = null;
    },
    isDown: () => fingers.size > 0,
  };
}
