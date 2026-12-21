/**
 * The vault's Switchboard client: one per Switchboard, the desktop host's own
 * when it declared one, and models enough to sign any batch the vault sends.
 */
import {
  GraphQLReactorClient,
  prepareSignedActions,
  resolveDocumentModelModule,
} from "@powerhousedao/reactor-browser";
import type { DocumentModelModule } from "document-model";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toEnvelopes } from "./action-envelope.js";
import { vaultClientFor, vaultClientModels, vaultWriteClient } from "./vault-client.js";

const HOST_SLOT = "__knowledgeVaultHost";

function stubWindow(ph: Record<string, unknown> = {}) {
  vi.stubGlobal("window", { ph, location: { hostname: "localhost" } });
}

beforeEach(() => stubWindow());
afterEach(() => {
  delete (globalThis as Record<string, unknown>)[HOST_SLOT];
  vi.unstubAllGlobals();
});

describe("vaultClientFor", () => {
  it("builds one client per Switchboard and hands the same one back", () => {
    const a = vaultClientFor("https://a.example/graphql");
    expect(a).toBeInstanceOf(GraphQLReactorClient);
    expect(vaultClientFor("https://a.example/graphql")).toBe(a);
    expect(vaultClientFor("https://b.example/graphql")).not.toBe(a);
  });
});

describe("vaultWriteClient", () => {
  it("is the vault's client for the Switchboard the page talks to", () => {
    expect(vaultWriteClient()).toBe(vaultClientFor("http://localhost:4001/graphql"));
  });

  it("is the desktop host's own client when the host declared itself", () => {
    const hostClient = new GraphQLReactorClient({
      url: "http://127.0.0.1:4201/graphql",
      graphqlClient: {} as never,
      documentModels: () => [],
    });
    (globalThis as Record<string, unknown>)[HOST_SLOT] = {
      kind: "desktop",
      switchboardOrigin: "http://127.0.0.1:4201",
    };
    stubWindow({ reactorClient: hostClient });
    expect(vaultWriteClient()).toBe(hostClient);
  });

  it("keeps its own client when an undeclared page holds a Switchboard client", () => {
    const other = new GraphQLReactorClient({
      url: "http://localhost:4001/graphql",
      graphqlClient: {} as never,
      documentModels: () => [],
    });
    stubWindow({ reactorClient: other });
    expect(vaultWriteClient()).not.toBe(other);
  });
});

describe("vaultClientModels", () => {
  it("covers every document type the vault creates", () => {
    const types = new Set(vaultClientModels().map((m) => m.documentModel.global.id));
    for (const type of [
      "bai/knowledge-note",
      "bai/moc",
      "bai/source",
      "bai/pipeline-queue",
      "bai/health-report",
      "bai/vault-config",
      "bai/observation",
      "bai/tension",
      "bai/derivation",
      "bai/research-claim",
      "bai/wbs",
      "powerhouse/scopeofwork",
    ]) {
      expect(types, type).toContain(type);
    }
  });

  it("adds the models Connect has loaded after the vault's own", () => {
    const own = vaultClientModels();
    const loaded = { documentModel: { global: { id: "powerhouse/workflow" } }, reducer: () => {} };
    stubWindow({ vetraPackageManager: { packages: [{ documentModels: [loaded] }] } });
    expect(vaultClientModels()).toEqual([...own, loaded]);
  });

  it("lets the stack sign a batch of a vault document, in the order given", async () => {
    const models = vaultClientModels();
    const latest: DocumentModelModule<any> = resolveDocumentModelModule(models, "bai/knowledge-note");
    const document = latest.utils.createDocument();
    const module = resolveDocumentModelModule(
      models,
      document.header.documentType,
      (document.state as { document: { version: number } }).document.version,
    );
    const at = "2026-12-15T10:00:00.000Z";
    const actions = toEnvelopes([
      { type: "SET_TITLE", input: { title: "Signed writes keep their order", updatedAt: at } },
      { type: "SET_DESCRIPTION", input: { description: "A batch is signed action by action.", updatedAt: at } },
      { type: "SET_NOTE_TYPE", input: { noteType: "CONCEPT", updatedAt: at } },
    ]);
    const signAction = vi.fn(async () => ["t", "did:key:test", "h", "p", "s"] as [string, string, string, string, string]);
    const signer = {
      user: { address: "0x0000000000000000000000000000000000000001", networkId: "eip155", chainId: 1 },
      app: { name: "vault-test", key: "did:key:test" },
      publicKey: {} as CryptoKey,
      sign: async () => new Uint8Array(),
      verify: async () => {},
      signAction,
    };

    const signed = await prepareSignedActions(actions, document, signer, module);

    expect(signed.map((a) => a.id)).toEqual(actions.map((a) => a.id));
    expect(signed.every((a) => a.context?.signer?.signatures.length === 1)).toBe(true);
    const indices = signed.map((a) => a.context?.prevOpIndex ?? NaN);
    expect(indices.slice(1).map((index, i) => index - indices[i])).toEqual([1, 1]);
    expect(new Set(signed.map((a) => a.context?.prevOpHash)).size).toBe(3);
    expect(signAction).toHaveBeenCalledTimes(3);
  });
});
