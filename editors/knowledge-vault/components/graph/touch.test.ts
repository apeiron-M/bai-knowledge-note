import { describe, expect, it } from "vitest";
import type { Point } from "./model.js";
import type { RenderView } from "./renderer.js";
import { graphTouch, keepInView, zoomAt } from "./touch.js";

const at = (x: number, y: number): Point => ({ x, y });

/** A 400 x 800 screen over a graph from -1000 to 1000, with one node "n" at screen (100, 100). */
function setUp(o: { calm?: boolean } = {}) {
  let view: RenderView = { scale: 1, x: 200, y: 400 };
  const said: string[] = [];
  const touch = graphTouch({
    view: () => view,
    setView: (next) => (view = next),
    limits: () => ({ min: 0.1, max: 4 }),
    bounds: () => ({ minX: -1000, minY: -1000, maxX: 1000, maxY: 1000 }),
    size: () => ({ width: 400, height: 800 }),
    nodeAt: (p) => (Math.hypot(p.x - 100, p.y - 100) < 20 ? "n" : null),
    onTap: (id) => said.push(`tap ${id}`),
    onGrab: (id) => (said.push(`grab ${id}`), true),
    onDrag: (p) => said.push(`drag ${p.x},${p.y}`),
    onDrop: () => said.push("drop"),
    calm: () => o.calm ?? false,
  });
  return {
    touch,
    said,
    view: () => view,
    /** The point of the graph that lies under a point of the screen. */
    under: (p: Point) =>
      at((p.x - view.x) / view.scale, (p.y - view.y) / view.scale),
    frames(from: number, to: number) {
      for (let t = from; t <= to; t += 16) touch.step(t);
    },
    tap(p: Point, t: number) {
      touch.down(1, p, t);
      touch.up(1, p, t + 40);
    },
  };
}

describe("one finger", () => {
  it("moves the graph with it, also from a node", () => {
    const s = setUp();
    s.touch.down(1, at(100, 100), 0);
    s.touch.move(1, at(120, 100), 16);
    const before = s.under(at(120, 100));
    s.touch.move(1, at(180, 160), 32);
    expect(s.under(at(180, 160))).toEqual(before);
    s.frames(32, 1000);
    expect(s.said).toEqual([]);
  });

  it("glides on after a quick pull, slows down and stops", () => {
    const s = setUp();
    s.touch.down(1, at(200, 400), 0);
    for (let i = 1; i <= 6; i++) s.touch.move(1, at(200 + i * 15, 400), i * 16);
    s.touch.up(1, at(290, 400), 100);
    const left = s.view().x;
    s.frames(110, 200);
    const early = s.view().x;
    expect(early).toBeGreaterThan(left + 20);
    s.frames(210, 4000);
    const end = s.view().x;
    expect(end).toBeGreaterThan(early);
    s.frames(4016, 5000);
    expect(s.view().x).toBe(end);
  });

  it("doesn't glide after a finger that stopped before it left", () => {
    const s = setUp();
    s.touch.down(1, at(200, 400), 0);
    for (let i = 1; i <= 6; i++) s.touch.move(1, at(200 + i * 15, 400), i * 16);
    s.touch.up(1, at(290, 400), 400);
    const left = s.view();
    s.frames(410, 1000);
    expect(s.view()).toEqual(left);
  });

  it("stops a glide, and chooses nothing by that", () => {
    const s = setUp();
    s.touch.down(1, at(200, 400), 0);
    for (let i = 1; i <= 6; i++) s.touch.move(1, at(200 + i * 15, 400), i * 16);
    s.touch.up(1, at(290, 400), 100);
    s.frames(110, 160);
    s.tap(at(100, 100), 170);
    const stopped = s.view();
    s.frames(220, 1200);
    expect(s.view()).toEqual(stopped);
    expect(s.said).toEqual([]);
  });

  it("never takes the whole graph off the screen", () => {
    const s = setUp();
    s.touch.down(1, at(0, 400), 0);
    for (let i = 1; i <= 50; i++) s.touch.move(1, at(i * 400, 400), i * 16);
    // The left edge of the graph stays left of the screen's right edge.
    expect(-1000 * s.view().scale + s.view().x).toBeLessThan(400);
  });
});

describe("taps", () => {
  it("chooses a node, once no second tap can follow", () => {
    const s = setUp();
    s.tap(at(105, 95), 0);
    s.frames(40, 200);
    expect(s.said).toEqual([]);
    s.frames(200, 400);
    expect(s.said).toEqual(["tap n"]);
  });

  it("chooses nothing beside every node", () => {
    const s = setUp();
    s.tap(at(300, 600), 0);
    s.frames(40, 400);
    expect(s.said).toEqual(["tap null"]);
  });

  it("forgives a finger's tremble", () => {
    const s = setUp();
    const before = s.view();
    s.touch.down(1, at(100, 100), 0);
    s.touch.move(1, at(104, 103), 20);
    s.touch.up(1, at(104, 103), 60);
    s.frames(60, 500);
    expect(s.said).toEqual(["tap n"]);
    expect(s.view()).toEqual(before);
  });

  it("zooms in around two taps, and chooses nothing", () => {
    const s = setUp();
    const before = s.under(at(100, 100));
    s.tap(at(100, 100), 0);
    s.frames(40, 150);
    s.tap(at(100, 100), 160);
    s.frames(210, 1000);
    expect(s.view().scale).toBeCloseTo(2);
    expect(s.under(at(100, 100)).x).toBeCloseTo(before.x);
    expect(s.under(at(100, 100)).y).toBeCloseTo(before.y);
    expect(s.said).toEqual([]);
  });

  it("zooms with the second tap held: down is in, up is out", () => {
    const s = setUp();
    s.tap(at(200, 400), 0);
    s.touch.down(1, at(200, 400), 150);
    s.touch.move(1, at(200, 412), 166);
    s.touch.move(1, at(200, 500), 182);
    expect(s.view().scale).toBeGreaterThan(1.5);
    s.touch.move(1, at(200, 300), 198);
    expect(s.view().scale).toBeLessThan(1);
    s.touch.up(1, at(200, 300), 214);
    s.frames(214, 1000);
    expect(s.said).toEqual([]);
  });

  it("zooms at once for who wants no motion", () => {
    const s = setUp({ calm: true });
    s.tap(at(200, 400), 0);
    s.tap(at(200, 400), 150);
    expect(s.view().scale).toBe(2);
  });
});

describe("two fingers", () => {
  function pinch(s: ReturnType<typeof setUp>) {
    s.touch.down(1, at(150, 400), 0);
    s.touch.down(2, at(250, 400), 10);
    // Over the tremble first: the zoom starts from here.
    s.touch.move(1, at(140, 400), 20);
    s.touch.move(2, at(260, 400), 21);
  }

  it("keep what lies under them under them", () => {
    const s = setUp();
    pinch(s);
    const a = s.under(at(140, 400));
    const b = s.under(at(260, 400));
    for (let i = 1; i <= 10; i++) {
      s.touch.move(1, at(140 - i * 5, 400 + i * 4), 20 + i * 16);
      s.touch.move(2, at(260 + i * 7, 400 + i * 4), 21 + i * 16);
    }
    expect(s.view().scale).toBeGreaterThan(1.5);
    expect(s.under(at(90, 440)).x).toBeCloseTo(a.x);
    expect(s.under(at(90, 440)).y).toBeCloseTo(a.y);
    expect(s.under(at(330, 440)).x).toBeCloseTo(b.x);
  });

  it("zoom no further than the limits, and turn back at once there", () => {
    const s = setUp();
    pinch(s);
    s.touch.move(2, at(1400, 400), 40);
    expect(s.view().scale).toBe(4);
    s.touch.move(2, at(1300, 400), 56);
    expect(s.view().scale).toBeLessThan(4);
  });

  it("become one that moves the graph on, without a jump, a tap or a glide", () => {
    const s = setUp();
    pinch(s);
    s.touch.move(2, at(300, 400), 40);
    const before = s.view();
    s.touch.up(2, at(300, 400), 56);
    expect(s.view()).toEqual(before);
    s.touch.move(1, at(150, 420), 72);
    expect(s.view()).toEqual({
      ...before,
      x: before.x + 10,
      y: before.y + 20,
    });
    s.touch.up(1, at(150, 420), 400);
    const after = s.view();
    s.frames(400, 1000);
    expect(s.view()).toEqual(after);
    expect(s.said).toEqual([]);
  });

  it("zoom out with one tap", () => {
    const s = setUp();
    s.touch.down(1, at(150, 400), 0);
    s.touch.down(2, at(250, 400), 15);
    s.touch.up(1, at(150, 400), 90);
    s.touch.up(2, at(250, 400), 100);
    s.frames(100, 1000);
    expect(s.view().scale).toBeCloseTo(0.5);
    expect(s.said).toEqual([]);
  });

  it("aren't disturbed by a third", () => {
    const s = setUp();
    pinch(s);
    const before = s.view();
    s.touch.down(3, at(10, 10), 40);
    s.touch.move(3, at(90, 90), 50);
    s.touch.up(3, at(90, 90), 60);
    expect(s.view()).toEqual(before);
  });
});

describe("a finger that rests on a node", () => {
  it("picks it up, moves it and puts it down; the graph stays", () => {
    const s = setUp();
    const before = s.view();
    s.touch.down(1, at(100, 100), 0);
    s.frames(16, 480);
    expect(s.said).toEqual(["grab n"]);
    s.touch.move(1, at(150, 160), 500);
    s.touch.down(2, at(300, 300), 510);
    s.touch.up(1, at(150, 160), 520);
    s.frames(520, 1200);
    expect(s.said).toEqual(["grab n", "drag 150,160", "drop"]);
    expect(s.view()).toEqual(before);
  });

  it("picks it up also when no frame came between the rest and the move", () => {
    const s = setUp();
    const before = s.view();
    s.touch.down(1, at(100, 100), 0);
    s.touch.step(120);
    s.touch.move(1, at(130, 100), 430);
    s.touch.up(1, at(130, 100), 450);
    expect(s.said).toEqual(["grab n", "drag 130,100", "drop"]);
    expect(s.view()).toEqual(before);
  });

  it("puts it down when the browser takes the finger away", () => {
    const s = setUp();
    s.touch.down(1, at(100, 100), 0);
    s.frames(16, 480);
    s.touch.cancel(1);
    s.frames(480, 1000);
    expect(s.said).toEqual(["grab n", "drop"]);
    expect(s.touch.isDown()).toBe(false);
  });

  it("does nothing beside every node", () => {
    const s = setUp();
    s.touch.down(1, at(300, 600), 0);
    s.frames(16, 700);
    s.touch.up(1, at(300, 600), 710);
    s.frames(720, 1200);
    expect(s.said).toEqual([]);
  });
});

it("a finger taken away by the browser taps nothing", () => {
  const s = setUp();
  s.touch.down(1, at(100, 100), 0);
  s.touch.cancel(1);
  s.frames(16, 600);
  expect(s.said).toEqual([]);
});

it("moves by itself where it is told, to the pixel", () => {
  const s = setUp();
  s.touch.shift(0, -120);
  s.frames(0, 400);
  expect(s.view().y).toBeCloseTo(280);
});

it("zoomAt keeps the point in place; keepInView leaves a good view alone", () => {
  const view = { scale: 1, x: 10, y: 20 };
  expect(zoomAt(view, 2, at(10, 20))).toEqual({ scale: 2, x: 10, y: 20 });
  const box = { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const good = { scale: 1, x: 150, y: 350 };
  expect(keepInView(good, box, 400, 800)).toBe(good);
  expect(keepInView({ scale: 1, x: 900, y: -900 }, box, 400, 800)).toEqual({
    scale: 1,
    x: 300,
    y: 0,
  });
});
