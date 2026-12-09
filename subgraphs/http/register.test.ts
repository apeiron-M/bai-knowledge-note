import type { BaseSubgraph } from "@powerhousedao/reactor-api";
import type { IHttpScope, ScopedRouteHandle } from "@powerhousedao/shared/processors";
import { describe, expect, it, vi } from "vitest";
import { HttpSubgraph } from "./index.js";
import { registerHttpRoutes } from "./register.js";

/**
 * A scope like the Switchboard's: a method and path can be registered once, and
 * registering them again throws until the first registration is disposed.
 */
function strictScope(refuse?: string) {
  const registered = new Set<string>();
  const add = (method: string) => (path: string) => {
    const key = `${method} ${path}`;
    if (key === refuse) throw new Error(`Route ${key} cannot be registered`);
    if (registered.has(key)) throw new Error(`Route ${key} is already registered`);
    registered.add(key);
    return { url: `http://h/${path}`, dispose: () => void registered.delete(key) } satisfies ScopedRouteHandle;
  };
  const scope = {
    owner: "@powerhousedao/knowledge-note",
    baseUrl: "http://h",
    get: add("GET"),
    post: add("POST"),
    put: add("PUT"),
    patch: add("PATCH"),
    delete: add("DELETE"),
    head: add("HEAD"),
  } as unknown as IHttpScope;
  return { scope, registered };
}

const subgraph = {} as BaseSubgraph;

describe("registering the REST routes", () => {
  it("returns every route it registered, and registers again once they are disposed", () => {
    const { scope, registered } = strictScope();
    const routes = registerHttpRoutes(scope, subgraph);
    expect(routes.length).toBe(registered.size);
    expect(registered).toContain("GET ping");
    expect(registered).toContain("POST notes");
    expect(registered).toContain("GET stats"); // registered by another module, through the same scope

    // A second instance on the same scope, as after a code change, cannot register over the first...
    expect(() => registerHttpRoutes(scope, subgraph)).toThrow("already registered");
    expect(registered.size).toBe(routes.length);
    // ...until the first disposes its routes.
    for (const route of routes) route.dispose();
    expect(registered.size).toBe(0);
    expect(registerHttpRoutes(scope, subgraph)).toHaveLength(routes.length);
  });

  it("takes back the routes it had registered when one registration fails", () => {
    const { scope, registered } = strictScope("POST notes");
    expect(() => registerHttpRoutes(scope, subgraph)).toThrow("POST notes");
    expect(registered.size).toBe(0);
  });
});

describe("the HTTP subgraph, replaced by the Switchboard", () => {
  it("disposes its routes when it is disconnected, so the next instance serves the new code", async () => {
    const { scope, registered } = strictScope();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    // The class without its constructor: only the HTTP scope matters here.
    const instance = () =>
      Object.create(HttpSubgraph.prototype, {
        http: { value: scope },
        routes: { value: [], writable: true },
      }) as HttpSubgraph;

    const first = instance();
    await first.onSetup();
    const count = registered.size;
    expect(count).toBeGreaterThan(20);

    await first.onDisconnect();
    expect(registered.size).toBe(0);

    await instance().onSetup();
    expect(registered.size).toBe(count);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
