// @ts-check
/**
 * Give a local vault its pipeline: the Knowledge Vault connection and the
 * "Vault pipeline (auto)" workflow, built from the template the desktop app
 * uses (pieces/knowledge-vault/templates/pipeline.json), in the Switchboard's
 * Workflows drive. `bun run vetra` runs it at start (hosts/vetra/plugins/
 * vault-pipeline.js); `node scripts/seed-vault-pipeline.mjs` runs it by hand.
 *
 * Local only, by construction. The connection signs in with a placeholder
 * token, which a Switchboard accepts only with sign-in off and
 * KNOWLEDGE_VAULT_OPEN_MODE on (subgraphs/http/lib/authorize.ts): with sign-in
 * on, this does nothing.
 *
 * The one value a developer supplies is the LLM key, and it never passes
 * through here: they paste it into the Knowledge Vault connection in Workflow
 * Studio, which stores it encrypted. The workflow is created published and on
 * all the same. Until the connection has a key each queued source fails at its
 * first model call, before it touches the task, and the trigger gives a source
 * at most three tries per phase; switching the workflow off and on makes the
 * trigger forget those tries.
 *
 * Idempotent. A pipeline already in the drive is left alone, except that one
 * an earlier version of this left off is turned on. One the developer deleted
 * is not created again: `.ph/knowledge-vault-pipeline.json` remembers that it
 * was made (`--force` overrides).
 */
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { instantiate } from "./workflow-template.mjs";

export const PIECE = "@powerhousedao/piece-knowledge-vault";
export const CONNECTOR = `${PIECE}#knowledge-vault`;
export const DEFAULT_MODEL = "openai/gpt-6-luna";
export const DEFAULT_LLM_BASE_URL = "https://openrouter.ai/api/v1";
/** Any bearer resolves to the open-mode owner on a Switchboard with sign-in off; this one says why it is there. */
export const LOCAL_TOKEN = "local-open-mode";
export const WORKFLOW_NAME = "Vault pipeline (auto)";
export const CONNECTION_NAME = "Knowledge Vault";
const TEMPLATE = new URL("../../pieces/knowledge-vault/templates/pipeline.json", import.meta.url);
const PACKAGE = new URL("../../package.json", import.meta.url);

const on = (/** @type {string | undefined} */ value) => /^(1|true|yes|on)$/i.test((value ?? "").trim());

/**
 * What the environment asks for.
 * @param {NodeJS.ProcessEnv} env
 */
export function settingsFrom(env) {
  return {
    enabled: (env.KNOWLEDGE_VAULT_SEED_PIPELINE ?? "1").trim() !== "0",
    openMode: on(env.KNOWLEDGE_VAULT_OPEN_MODE) && !on(env.AUTH_ENABLED),
    model: env.KNOWLEDGE_VAULT_LLM_MODEL?.trim() || DEFAULT_MODEL,
    llmBaseUrl: env.KNOWLEDGE_VAULT_LLM_BASE_URL?.trim() || DEFAULT_LLM_BASE_URL,
    egress: (env.PH_WORKFLOWS_EGRESS_ALLOW_ADDRESSES ?? "").trim() !== "",
  };
}

/**
 * @typedef {(query: string, variables?: Record<string, unknown>) => Promise<any>} Gql
 * @typedef {{ type: string, input: unknown }} Op
 * @typedef {{ vaultDriveId: string, workflowsDriveId: string, connectionId: string, workflowId: string, enabled: boolean }} Marker
 */

/** A GraphQL caller for a Switchboard with sign-in off. @param {string} url @returns {Gql} */
export function client(url) {
  return async (query, variables = {}) => {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(60_000),
    });
    const body = /** @type {{ data?: any, errors?: Array<{ message: string }> }} */ (await response.json());
    if (body.errors?.length) throw new Error(body.errors.map((e) => e.message).join("; "));
    return body.data;
  };
}

/** @param {Gql} gql @param {string} idOrSlug */
export async function readDocument(gql, idOrSlug) {
  const data = await gql(
    `query($id: String!) { document(idOrSlug: $id) { document { id documentType state } } }`,
    { id: idOrSlug },
  );
  return /** @type {{ id: string, documentType: string, state: any }} */ (data.document.document);
}

/**
 * A drive, once the Switchboard has created it: under `ph run` its drives come after the plugins' hooks.
 * @param {Gql} gql @param {string} slug @param {number} waitMs
 */
async function waitForDrive(gql, slug, waitMs) {
  const until = Date.now() + waitMs;
  for (;;) {
    try {
      return await readDocument(gql, slug);
    } catch (error) {
      if (Date.now() > until) throw new Error(`no "${slug}" drive after ${Math.round(waitMs / 1000)} s: ${String(error)}`);
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
  }
}

/**
 * A new document in the drive, under a readable name: `createEmptyDocument` names the drive's entry after the id.
 * @param {Gql} gql @param {string} documentType @param {string} driveId @param {string} name
 */
export async function createDocument(gql, documentType, driveId, name) {
  const data = await gql(
    `mutation($type: String!, $parent: String) { createEmptyDocument(documentType: $type, parentIdOrSlug: $parent) { id } }`,
    { type: documentType, parent: driveId },
  );
  const id = /** @type {string} */ (data.createEmptyDocument.id);
  await execute(gql, driveId, [{ type: "UPDATE_NODE", input: { id, name } }]);
  return id;
}

/**
 * Dispatch `ops` in their order. The reactor orders a batch by timestamp and then by action id, so actions that
 * share a timestamp land in the order of their random ids: a step before the trigger its edge leaves from, a
 * SET_CONNECTOR after the SET_CONFIG it clears. One millisecond apart keeps them in the order given.
 * @param {Gql} gql @param {string} id @param {Op[]} ops
 */
export async function execute(gql, id, ops) {
  const start = Date.now();
  const actions = ops.map((o, index) => ({
    id: randomUUID(),
    type: o.type,
    input: o.input,
    scope: "global",
    timestampUtcMs: new Date(start + index).toISOString(),
  }));
  await gql(
    `mutation($id: String!, $actions: [ActionInput!]!) { execute(documentIdOrSlug: $id, actions: $actions) { id } }`,
    { id, actions },
  );
}

/** @param {Gql} gql @param {string} value @param {string} label @param {string} documentId */
async function createSecret(gql, value, label, documentId) {
  const data = await gql(
    `mutation($value: String!, $label: String, $doc: String!) { workflowRuntime { createSecret(value: $value, label: $label, documentId: $doc) { ref } } }`,
    { value, label, doc: documentId },
  );
  return /** @type {string} */ (data.workflowRuntime.createSecret.ref);
}

/** The version of the piece the runtime offers, else this package's own (they are published together). @param {Gql} gql */
async function pieceVersion(gql) {
  try {
    const data = await gql(`{ workflowRuntime { pieceCatalog } }`);
    const catalog = /** @type {Array<{ name: string, version: string }>} */ (data.workflowRuntime.pieceCatalog);
    const piece = catalog.find((p) => p.name === PIECE);
    if (piece?.version) return piece.version;
  } catch {
    // fall through to the package's own version
  }
  return /** @type {{ version: string }} */ (JSON.parse(readFileSync(PACKAGE, "utf8"))).version;
}

/**
 * The pipeline and its connection, when the drive already holds them, found by what they are rather than by
 * name: a Knowledge Vault connection to this Switchboard, and a workflow on the pipeline trigger of this vault.
 * @param {Gql} gql @param {{ state: any }} workflowsDrive @param {string} origin @param {string} vaultDriveId
 */
async function findExisting(gql, workflowsDrive, origin, vaultDriveId) {
  /** @type {Array<{ id: string, documentType: string }>} */
  const nodes = workflowsDrive.state?.global?.nodes ?? [];
  /** @type {{ connectionId?: string, connectionHasLlm?: boolean, workflowId?: string, workflowEnabled?: boolean }} */
  const found = {};
  for (const node of nodes) {
    if (node.documentType !== "powerhouse/connection" && node.documentType !== "powerhouse/workflow") continue;
    const { state } = await readDocument(gql, node.id);
    const global = state?.global ?? {};
    const text = JSON.stringify(global);
    const config = typeof global.config === "string" ? JSON.parse(global.config) : (global.config ?? {});
    // An empty address means the Switchboard the workflow runs on.
    const address = String(config.base_url ?? "").trim().replace(/\/+$/, "");
    const here = address === "" || address === origin.replace(/\/+$/, "");
    if (node.documentType === "powerhouse/connection" && global.connectorId === CONNECTOR && here && !found.connectionId) {
      found.connectionId = node.id;
      found.connectionHasLlm = (global.secretRefs ?? []).some((/** @type {{ name: string }} */ r) => r.name === "llm_api_key");
    }
    const pipeline = text.includes(`"${PIECE}"`) && text.includes('"new-pipeline-task"') && text.includes(`"${vaultDriveId}"`);
    if (node.documentType === "powerhouse/workflow" && pipeline && !found.workflowId) {
      found.workflowId = node.id;
      found.workflowEnabled = global.status === "ENABLED";
    }
  }
  return found;
}

/** @param {string} path @returns {Marker | undefined} */
function readMarker(path) {
  try {
    return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : undefined;
  } catch {
    return undefined;
  }
}

/** @param {string} path @param {Marker} marker */
function writeMarker(path, marker) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(marker, null, 2)}\n`);
}

/**
 * `force` creates the pipeline even when the marker says one was made before and the developer deleted it.
 * @param {{ graphqlUrl: string, origin: string, markerPath: string, env?: NodeJS.ProcessEnv, log?: (line: string) => void, waitMs?: number, force?: boolean }} options
 * @returns {Promise<{ outcome: "skipped" | "exists" | "updated" | "created", connectionId?: string, workflowId?: string, enabled?: boolean }>}
 */
export async function seedVaultPipeline(options) {
  const { graphqlUrl, origin, markerPath, env = process.env, log = console.log, waitMs = 180_000 } = options;
  const s = settingsFrom(env);
  if (!s.enabled) return { outcome: "skipped" };
  if (!s.openMode) {
    log("[vault-pipeline] skipped: the pipeline is created only with sign-in off and KNOWLEDGE_VAULT_OPEN_MODE=1 (see .env.example). With sign-in on, build it in Workflow Studio with a Renown token.");
    return { outcome: "skipped" };
  }
  const gql = client(graphqlUrl);
  const vault = await waitForDrive(gql, "knowledge-vault", waitMs);
  const workflows = await waitForDrive(gql, "workflows", waitMs);
  const marker = readMarker(markerPath);
  const found = await findExisting(gql, workflows, origin, vault.id);
  const keyHint = `"${WORKFLOW_NAME}" is on, but every source fails at its first model call until the Knowledge Vault connection has an LLM key: open the connection in Workflow Studio (the Vault workflows drive), paste the key into "LLM API key" and save. Sources queued before that are tried again once you switch the workflow off and on`;

  // A pipeline on this vault is never made twice, whatever its connection looks like.
  if (found.workflowId) {
    let enabled = Boolean(found.workflowEnabled);
    let outcome = /** @type {"exists" | "updated"} */ ("exists");
    // Left off by a version of this that created the pipeline off without a key. One the developer turned off stays off.
    if (!enabled && marker?.workflowId === found.workflowId && marker.enabled === false) {
      await execute(gql, found.workflowId, [{ type: "SET_WORKFLOW_STATUS", input: { status: "ENABLED" } }]);
      enabled = true;
      outcome = "updated";
      log(`[vault-pipeline] turned "${WORKFLOW_NAME}" on`);
    }
    if (enabled && !found.connectionHasLlm) log(`[vault-pipeline] ${keyHint}.`);
    const connectionId = found.connectionId ?? marker?.connectionId ?? "";
    writeMarker(markerPath, { vaultDriveId: vault.id, workflowsDriveId: workflows.id, connectionId, workflowId: found.workflowId, enabled });
    return { outcome, connectionId, workflowId: found.workflowId, enabled };
  }
  if (marker && marker.vaultDriveId === vault.id && !options.force) {
    log(`[vault-pipeline] "${WORKFLOW_NAME}" was created before and is gone now, so it is not created again. Run \`node scripts/seed-vault-pipeline.mjs --force\` to have it back.`);
    return { outcome: "skipped" };
  }

  const template = JSON.parse(readFileSync(TEMPLATE, "utf8"));
  const version = await pieceVersion(gql);
  // A connection to this Switchboard already in the drive (made by hand, or by a run that stopped halfway) is
  // reused as it is; only a new connection gets the template's operations.
  const reuse = found.connectionId !== undefined;
  const connectionId = found.connectionId ?? (await createDocument(gql, "powerhouse/connection", workflows.id, CONNECTION_NAME));
  const tokenRef = reuse ? "reused" : await createSecret(gql, LOCAL_TOKEN, "Knowledge Vault access token (local, open mode)", connectionId);
  const workflowId = await createDocument(gql, "powerhouse/workflow", workflows.id, WORKFLOW_NAME);
  const enabled = true;
  const ops = instantiate(
    template,
    {
      CONNECTION_ID: connectionId,
      CONNECTION_NAME,
      DRIVE_ID: vault.id,
      LLM_BASE_URL: s.llmBaseUrl,
      LLM_MODEL: s.model,
      // Empty: the template's LLM secret is left out, for the developer to add in Workflow Studio.
      LLM_SECRET_REF: "",
      NOW: new Date().toISOString(),
      PIECE_VERSION: version,
      SWITCHBOARD_ORIGIN: origin,
      TOKEN_SECRET_REF: tokenRef,
      WORKFLOW_NAME,
    },
  );
  if (!reuse) await execute(gql, connectionId, ops.connection);
  await execute(gql, workflowId, ops.workflow);
  writeMarker(markerPath, { vaultDriveId: vault.id, workflowsDriveId: workflows.id, connectionId, workflowId, enabled });

  log(`[vault-pipeline] created "${WORKFLOW_NAME}" and its Knowledge Vault connection in the Workflows drive (piece ${version}, model ${s.model}).`);
  if (!found.connectionHasLlm) log(`[vault-pipeline] ${keyHint}.`);
  if (!s.egress) {
    log("[vault-pipeline] PH_WORKFLOWS_EGRESS_ALLOW_ADDRESSES is not set: the workflow runtime refuses to call this Switchboard on localhost until it is (127.0.0.1/32,::1/128, see .env.example).");
  }
  return { outcome: "created", connectionId, workflowId, enabled };
}
