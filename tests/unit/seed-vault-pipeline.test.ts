import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CONNECTOR, LOCAL_TOKEN, PIECE, seedVaultPipeline } from "../../scripts/lib/seed-vault-pipeline.mjs";

type Action = { id: string; type: string; input: Record<string, unknown>; timestampUtcMs: string };
type Doc = { id: string; documentType: string; state: { global: Record<string, unknown> } };
/** The variables of the calls the seeder makes. */
type Vars = { id: string; type: string; actions: Action[]; value: string; doc: string };

/** A Switchboard that answers the handful of GraphQL calls the seeder makes, and records them. */
function fakeSwitchboard(docs: Doc[] = []) {
  const vault: Doc = { id: "vault-1", documentType: "powerhouse/document-drive", state: { global: { nodes: [] } } };
  const workflows: Doc = {
    id: "workflows-1",
    documentType: "powerhouse/document-drive",
    state: { global: { nodes: docs.map((d) => ({ id: d.id, documentType: d.documentType })) } },
  };
  const byId = new Map<string, Doc>([["knowledge-vault", vault], ["workflows", workflows], ["workflows-1", workflows], ...docs.map((d) => [d.id, d] as const)]);
  const executed: Array<{ id: string; actions: Action[] }> = [];
  const secrets: Array<{ value: string; documentId: string }> = [];
  let created = 0;
  const answer = (query: string, v: Vars) => {
    if (query.includes("document(idOrSlug")) {
      const doc = byId.get(v.id);
      return doc ? { data: { document: { document: doc } } } : { errors: [{ message: `Document not found: ${v.id}` }] };
    }
    if (query.includes("createEmptyDocument")) return { data: { createEmptyDocument: { id: `new-${++created}-${v.type.split("/")[1]}` } } };
    if (query.includes("execute(")) {
      executed.push({ id: v.id, actions: v.actions });
      return { data: { execute: { id: v.id } } };
    }
    if (query.includes("createSecret")) {
      secrets.push({ value: v.value, documentId: v.doc });
      return { data: { workflowRuntime: { createSecret: { ref: `secret://v1:${secrets.length}` } } } };
    }
    if (query.includes("pieceCatalog")) return { data: { workflowRuntime: { pieceCatalog: [{ name: PIECE, version: "9.9.9" }] } } };
    throw new Error(`unexpected query: ${query}`);
  };
  vi.stubGlobal("fetch", (_url: string, init: { body: string }) => {
    const { query, variables } = JSON.parse(init.body) as { query: string; variables: Vars };
    return Promise.resolve(new Response(JSON.stringify(answer(query, variables))));
  });
  return { executed, secrets };
}

const OPEN = { KNOWLEDGE_VAULT_OPEN_MODE: "1" };
const steps = (executed: Array<{ id: string; actions: Action[] }>) => executed.map((e) => [e.id, e.actions.map((a) => (a.type === "SET_WORKFLOW_STATUS" ? `${a.type} ${String(a.input.status)}` : a.type))]);
const base = () => {
  const dir = mkdtempSync(join(tmpdir(), "seed-"));
  return { graphqlUrl: "http://sb/graphql", origin: "http://localhost:4001", markerPath: join(dir, "marker.json"), log: () => {}, waitMs: 0 };
};
const existingPipeline = (withLlm: boolean, status = "ENABLED"): Doc[] => [
  {
    id: "conn-1",
    documentType: "powerhouse/connection",
    state: { global: { connectorId: CONNECTOR, config: { base_url: "http://localhost:4001" }, secretRefs: withLlm ? [{ name: "token" }, { name: "llm_api_key" }] : [{ name: "token" }] } },
  },
  {
    id: "wf-1",
    documentType: "powerhouse/workflow",
    state: { global: { status, trigger: { pieceName: PIECE, triggerName: "new-pipeline-task", config: { drive: "vault-1" } } } },
  },
];

afterEach(() => vi.unstubAllGlobals());

describe("seedVaultPipeline", () => {
  it("does nothing with sign-in on, or without open mode", async () => {
    const { executed } = fakeSwitchboard();
    expect((await seedVaultPipeline({ ...base(), env: { ...OPEN, AUTH_ENABLED: "true" } })).outcome).toBe("skipped");
    expect((await seedVaultPipeline({ ...base(), env: {} })).outcome).toBe("skipped");
    expect(executed).toEqual([]);
  });

  it("creates a named connection and a published workflow, switched on, in order", async () => {
    const { executed, secrets } = fakeSwitchboard();
    const log = vi.fn();
    const result = await seedVaultPipeline({ ...base(), env: OPEN, log });
    expect(result).toMatchObject({ outcome: "created", enabled: true });
    expect(secrets).toEqual([{ value: LOCAL_TOKEN, documentId: result.connectionId }]);
    const names = executed.filter((e) => e.id === "workflows-1").map((e) => e.actions[0].input);
    expect(names).toEqual([{ id: result.connectionId, name: "Knowledge Vault" }, { id: result.workflowId, name: "Vault pipeline (auto)" }]);
    const connection = executed.find((e) => e.id === result.connectionId)!.actions;
    expect(connection.filter((a) => a.type === "SET_SECRET_REF").map((a) => a.input.name)).toEqual(["token"]);
    const workflow = executed.find((e) => e.id === result.workflowId)!.actions;
    expect(workflow.at(-1)).toMatchObject({ type: "SET_WORKFLOW_STATUS", input: { status: "ENABLED" } });
    expect(JSON.stringify(workflow)).toContain('"pieceVersion":"9.9.9"');
    const times = workflow.map((a) => Date.parse(a.timestampUtcMs));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(new Set(times).size).toBe(times.length);
    // The key is the developer's to paste into the connection: the log says where.
    expect(log.mock.calls.flat().join("\n")).toContain("LLM API key");
  });

  it("never takes an LLM key from the environment", async () => {
    const { secrets } = fakeSwitchboard();
    await seedVaultPipeline({ ...base(), env: { ...OPEN, KNOWLEDGE_VAULT_LLM_API_KEY: "sk-or-test" } });
    expect(secrets.map((s) => s.value)).toEqual([LOCAL_TOKEN]);
  });

  it("turns on a pipeline an earlier version left off, never one turned off by someone else", async () => {
    const opts = base();
    writeFileSync(opts.markerPath, JSON.stringify({ vaultDriveId: "vault-1", workflowsDriveId: "workflows-1", connectionId: "conn-1", workflowId: "wf-1", enabled: false }));
    const { executed } = fakeSwitchboard(existingPipeline(false, "DRAFT"));
    expect(await seedVaultPipeline({ ...opts, env: OPEN })).toMatchObject({ outcome: "updated", enabled: true });
    expect(steps(executed)).toEqual([["wf-1", ["SET_WORKFLOW_STATUS ENABLED"]]]);
    // Once on, the marker says so: turning it off again sticks.
    expect(JSON.parse(readFileSync(opts.markerPath, "utf8"))).toMatchObject({ enabled: true });

    const second = fakeSwitchboard(existingPipeline(false, "DRAFT")); // no marker
    expect(await seedVaultPipeline({ ...base(), env: OPEN })).toMatchObject({ outcome: "exists", enabled: false });
    expect(second.executed).toEqual([]);
  });

  it("leaves an existing pipeline alone, and says so when its connection has no LLM key", async () => {
    const complete = fakeSwitchboard(existingPipeline(true));
    const quiet = vi.fn();
    expect((await seedVaultPipeline({ ...base(), env: OPEN, log: quiet })).outcome).toBe("exists");
    expect(complete.executed).toEqual([]);
    expect(complete.secrets).toEqual([]);
    expect(quiet).not.toHaveBeenCalled();

    const keyless = fakeSwitchboard(existingPipeline(false));
    const log = vi.fn();
    expect((await seedVaultPipeline({ ...base(), env: OPEN, log })).outcome).toBe("exists");
    expect(keyless.executed).toEqual([]);
    expect(log.mock.calls.flat().join("\n")).toContain("LLM API key");
  });

  it("does not bring back a pipeline the developer deleted, unless forced", async () => {
    const opts = base();
    writeFileSync(opts.markerPath, JSON.stringify({ vaultDriveId: "vault-1", workflowsDriveId: "workflows-1", connectionId: "c", workflowId: "w", enabled: true }));
    fakeSwitchboard();
    expect((await seedVaultPipeline({ ...opts, env: OPEN })).outcome).toBe("skipped");
    expect((await seedVaultPipeline({ ...opts, env: OPEN, force: true })).outcome).toBe("created");
  });
});
