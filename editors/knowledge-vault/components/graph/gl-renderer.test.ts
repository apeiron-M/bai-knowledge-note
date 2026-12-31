import { describe, expect, it, vi } from "vitest";
import { GlRenderer, shownEdges } from "./gl-renderer.js";

/**
 * A canvas whose WebGL context answers every call, which is all the renderer
 * needs to set itself up: constants are 0, every method returns an object
 * (truthy for a compile or link status), and extensions are the context.
 */
function fakeCanvas(opts: { lost?: boolean } = {}) {
  const listeners = new Map<string, Set<(e: Event) => void>>();
  const gl: unknown = new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === "isContextLost") return () => opts.lost ?? false;
        if (prop === "getExtension") return () => gl;
        if (typeof prop === "string" && /^[A-Z0-9_]+$/.test(prop)) return 0;
        return () => ({});
      },
    },
  );
  const canvas = {
    width: 1,
    height: 1,
    getContext: () => gl,
    addEventListener: (type: string, fn: (e: Event) => void) => {
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      set.add(fn);
    },
    removeEventListener: (type: string, fn: (e: Event) => void) => {
      listeners.get(type)?.delete(fn);
    },
  } as unknown as HTMLCanvasElement;
  const fire = (type: string) => {
    const event = { preventDefault: vi.fn() };
    for (const fn of listeners.get(type) ?? []) fn(event as unknown as Event);
    return event;
  };
  return { canvas, fire };
}

describe("GlRenderer and a context the browser takes away", () => {
  it("tells the view when the context is lost, and again when it is back", () => {
    const { canvas, fire } = fakeCanvas();
    const renderer = GlRenderer.create(canvas, "webgl");
    expect(renderer).not.toBeNull();
    const states: string[] = [];
    renderer!.onStateChange = (state) => states.push(state);

    // preventDefault on the loss is what lets the browser restore the context.
    expect(fire("webglcontextlost").preventDefault).toHaveBeenCalled();
    expect(states).toEqual(["lost"]);

    // The restored context holds no frame: the view has to draw again, and it
    // only draws when told something changed.
    fire("webglcontextrestored");
    expect(states).toEqual(["lost", "restored"]);
  });

  it("does not take a context that is handed over already lost", () => {
    const { canvas } = fakeCanvas({ lost: true });
    expect(GlRenderer.create(canvas, "webgl")).toBeNull();
  });

  it("stops reporting once it is destroyed", () => {
    const { canvas, fire } = fakeCanvas();
    const renderer = GlRenderer.create(canvas, "webgl")!;
    const onStateChange = vi.fn();
    renderer.onStateChange = onStateChange;
    renderer.destroy();
    fire("webglcontextlost");
    fire("webglcontextrestored");
    expect(onStateChange).not.toHaveBeenCalled();
  });
});

describe("shownEdges", () => {
  const colors = (...alphas: number[]) =>
    Uint8Array.from(alphas.flatMap((a) => [1, 2, 3, a]));

  it("leaves out the hidden ones and puts the highlighted ones first, each in their order", () => {
    // 230: highlighted (0.9). 140: a main link (0.55). 10: dimmed (0.04).
    const { edges, strong } = shownEdges(colors(140, 0, 230, 10, 0, 230));
    expect([...edges]).toEqual([2, 5, 0, 3]);
    expect(strong).toBe(2);
  });

  it("is empty where all are hidden", () => {
    expect(shownEdges(colors(0, 0)).edges).toHaveLength(0);
  });
});
