import { afterEach, describe, expect, it, vi } from "vitest";
import {
  resolveAuthEndpoint,
  resolveKnowledgeGraphEndpoint,
  resolveMcpEndpoint,
  resolveReactorEndpoint,
  resolveSwitchboardOrigin,
} from "./subgraph-endpoint.js";
import { setHostConfig } from "./host-config.js";

/**
 * Every Switchboard call in the vault — GraphQL, the REST package routes, the
 * auth subgraph, attachments — goes through `resolveSwitchboardOrigin`. A host
 * it does not recognise returns `null`, which is ALSO the right answer for a
 * co-hosted deployment, so the failure is silent: the app looks configured
 * until the first request comes back as Connect's own HTML. These cases pin
 * each Vetra host shape so a new domain cannot quietly fall through again.
 */
function onHost(hostname: string): void {
  vi.stubGlobal("window", { location: { hostname } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resolveSwitchboardOrigin", () => {
  it.each([
    // bare slug — a named Vetra domain
    ["my-vault.vetra.io", "https://switchboard.my-vault.vetra.io"],
    // subdomain
    ["connect.my-vault.vetra.io", "https://switchboard.my-vault.vetra.io"],
    // suffix — per-environment cloud deployments
    ["my-vault-1a2b3c4d-connect.vetra.io", "https://my-vault-1a2b3c4d-switchboard.vetra.io"],
    // a name that says connect, on any domain
    ["connect.vault.example.com", "https://switchboard.vault.example.com"],
    ["my-vault-connect.example.com", "https://my-vault-switchboard.example.com"],
    ["connect-dev.powerhouse.xyz", "https://switchboard-dev.powerhouse.xyz"],
    // local dev
    ["localhost", "http://localhost:4001"],
    ["127.0.0.1", "http://localhost:4001"],
  ])("maps %s to %s", (host, expected) => {
    onHost(host);
    expect(resolveSwitchboardOrigin()).toBe(expected);
  });

  // The suffix form is a single label under vetra.io too. If the bare-slug rule
  // ran first it would produce `switchboard.<slug>-connect.vetra.io`.
  it("keeps the suffix mapping for a -connect host rather than the bare-slug one", () => {
    onHost("my-vault-1a2b3c4d-connect.vetra.io");
    expect(resolveSwitchboardOrigin()).toBe("https://my-vault-1a2b3c4d-switchboard.vetra.io");
  });

  // A page already served from a Switchboard host is co-hosted: same-origin is
  // correct, and prefixing it would point at a host that does not exist.
  it.each(["switchboard.vetra.io", "my-vault-1a2b3c4d-switchboard.vetra.io"])(
    "leaves a Switchboard host (%s) same-origin",
    (host) => {
      onHost(host);
      expect(resolveSwitchboardOrigin()).toBeNull();
    },
  );

  it.each(["vault.example.com", "switchboard.my-vault.vetra.io"])(
    "returns null for a host it does not know (%s), meaning same-origin",
    (host) => {
      onHost(host);
      expect(resolveSwitchboardOrigin()).toBeNull();
    },
  );

  it("returns null outside a browser", () => {
    vi.stubGlobal("window", undefined);
    expect(resolveSwitchboardOrigin()).toBeNull();
  });
});

describe("endpoints built on the origin", () => {
  it("point every Switchboard surface at the new domain", () => {
    onHost("my-vault.vetra.io");
    expect(resolveReactorEndpoint()).toBe("https://switchboard.my-vault.vetra.io/graphql");
    expect(resolveAuthEndpoint()).toBe("https://switchboard.my-vault.vetra.io/graphql/auth");
    expect(resolveKnowledgeGraphEndpoint()).toBe(
      "https://switchboard.my-vault.vetra.io/graphql/knowledge-graph",
    );
  });

  it("fall back to relative paths when co-hosted", () => {
    onHost("vault.example.com");
    expect(resolveReactorEndpoint()).toBe("/graphql");
    expect(resolveAuthEndpoint()).toBe("/graphql/auth");
  });
});

describe("declared host configuration", () => {
  afterEach(() => setHostConfig(undefined));

  it("wins over the hostname heuristics", () => {
    onHost("localhost"); // would otherwise map to http://localhost:4001
    setHostConfig({ kind: "desktop", switchboardOrigin: "http://127.0.0.1:4201" });
    expect(resolveSwitchboardOrigin()).toBe("http://127.0.0.1:4201");
    expect(resolveReactorEndpoint()).toBe("http://127.0.0.1:4201/graphql");
    expect(resolveAuthEndpoint()).toBe("http://127.0.0.1:4201/graphql/auth");
    expect(resolveKnowledgeGraphEndpoint()).toBe(
      "http://127.0.0.1:4201/graphql/knowledge-graph",
    );
  });

  it("wins over the VITE_SUBGRAPH_URL escape hatch", () => {
    vi.stubEnv("VITE_SUBGRAPH_URL", "https://elsewhere.example/graphql/knowledge-graph");
    setHostConfig({ kind: "desktop", switchboardOrigin: "http://127.0.0.1:4201" });
    expect(resolveKnowledgeGraphEndpoint()).toBe(
      "http://127.0.0.1:4201/graphql/knowledge-graph",
    );
    vi.unstubAllEnvs();
  });

  it("leaves Connect behaviour untouched when no host is declared", () => {
    onHost("my-vault.vetra.io");
    expect(resolveSwitchboardOrigin()).toBe("https://switchboard.my-vault.vetra.io");
  });
});

describe("resolveMcpEndpoint", () => {
  afterEach(() => setHostConfig(undefined));
  it("names the engine the host declared — the desktop app's port, not Vetra's 4001", () => {
    setHostConfig({ kind: "desktop", switchboardOrigin: "http://127.0.0.1:4203" });
    expect(resolveMcpEndpoint()).toBe("http://127.0.0.1:4203/mcp");
  });
  it("falls back to the local Vetra engine when nothing is declared and no origin is known", () => {
    vi.stubGlobal("window", undefined);
    expect(resolveMcpEndpoint()).toBe("http://localhost:4001/mcp");
    vi.unstubAllGlobals();
  });
});

describe("resolveSwitchboardOrigin when Connect names its Switchboard", () => {
  const router = { describeRouting: () => ({ backends: ["switchboard-remote"] }) };

  it("uses the Switchboard Connect was configured with, whatever the hostname", () => {
    vi.stubGlobal("window", { location: { hostname: "localhost" }, ph: { reactorClient: router, defaultDrivesUrl: "http://localhost:4101/d/liberuum" } });
    expect(resolveSwitchboardOrigin()).toBe("http://localhost:4101");
    expect(resolveReactorEndpoint()).toBe("http://localhost:4101/graphql");
    vi.stubGlobal("window", { location: { hostname: "my-vault.vetra.io" }, ph: { reactorClient: router, defaultDrivesUrl: "https://other-switchboard.example/d/vault" } });
    expect(resolveSwitchboardOrigin()).toBe("https://other-switchboard.example");
  });

  it("does so too when a reactor runs in the tab, on a domain no rule knows", () => {
    vi.stubGlobal("window", { location: { hostname: "office.example.com" }, ph: { reactorClient: router, reactorClientModule: {}, defaultDrivesUrl: "https://api.example.net/d/vault" } });
    expect(resolveSwitchboardOrigin()).toBe("https://api.example.net");
    expect(resolveKnowledgeGraphEndpoint()).toBe("https://api.example.net/graphql/knowledge-graph");
  });

  it("falls back to the hostname only when Connect names none", () => {
    vi.stubGlobal("window", { location: { hostname: "my-vault.vetra.io" }, ph: { reactorClient: router, reactorClientModule: {} } });
    expect(resolveSwitchboardOrigin()).toBe("https://switchboard.my-vault.vetra.io");
  });

  it("still lets a declared desktop host win", () => {
    setHostConfig({ kind: "desktop", switchboardOrigin: "http://127.0.0.1:4201" });
    try {
      vi.stubGlobal("window", { location: { hostname: "localhost" }, ph: { reactorClient: router, defaultDrivesUrl: "http://localhost:4101/d/liberuum" } });
      expect(resolveSwitchboardOrigin()).toBe("http://127.0.0.1:4201");
    } finally {
      setHostConfig(undefined);
    }
  });
});

