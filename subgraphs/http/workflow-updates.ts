/**
 * Moves the workflows that use the Knowledge Vault piece onto the version this
 * Switchboard runs, signed by the workflow publisher.
 *
 * A step names its piece's exact version, so a release does not reach a
 * workflow until someone changes the version and publishes it, and a run acts
 * as whoever signed that publish. By hand that is a person's own wallet. With
 * KNOWLEDGE_VAULT_PUBLISHER_KEY set, the Switchboard does it at start as the
 * publisher instead: a Renown account of its own, never the Switchboard's key.
 * The value has the format of Grant Management's GRANTS_PUBLISHER_KEY.
 *
 * It only updates: it creates nothing, switches nothing on or off, and leaves
 * alone a workflow with unpublished edits, one that was never published and
 * one another app manages. A new published version also lifts a park, the
 * pause the runtime puts on a workflow after a failed run.
 *
 * `scripts/update-vault-workflows.mjs` runs this file directly under node, so
 * it imports packages only and uses no syntax that node cannot strip.
 */
import {
  createPrivateKey,
  createPublicKey,
  randomUUID,
  sign,
  type JsonWebKeyInput,
  type KeyObject,
} from "node:crypto";
import {
  actionSignerIdentity,
  actionSigningTarget,
  serializeSignature,
  signActionV2,
} from "@powerhousedao/shared/document-model";

export const KEY_NAME = "KNOWLEDGE_VAULT_PUBLISHER_KEY";
export const VAULT_PIECE = "@powerhousedao/piece-knowledge-vault";
/** The pieces a vault workflow is built from that the Switchboard ships itself. */
const PIECES = [
  VAULT_PIECE,
  "@powerhousedao/piece-core",
  "@powerhousedao/piece-reactor",
] as const;
const TAG = "[vault-workflows]";

/** Asks the Switchboard; the caller names the shape its query answers with. */
export type Gql = <T>(
  query: string,
  variables?: Record<string, unknown>,
) => Promise<T>;
type Op = { type: string; input: Record<string, unknown> };
type Block = {
  id?: string;
  pieceName?: string | null;
  pieceVersion?: string | null;
};
type Definition = {
  version?: number;
  trigger?: Block | null;
  steps?: Block[] | null;
  edges?: unknown;
  variables?: unknown;
  policy?: unknown;
};
export type WorkflowState = Definition & {
  name?: string;
  status?: string;
  published?: Definition | null;
  managedBy?: { label?: string } | null;
};
type Runtime<T> = { workflowRuntime?: T | null } | null;
type DocumentAnswer<T> = { document: { document: T } };
type SavedKey = {
  keyPair?: { privateKey?: JsonWebKeyInput["key"] };
  user?: {
    address?: unknown;
    networkId?: unknown;
    chainId?: unknown;
    credential?: { expirationDate?: string };
  };
} | null;
type JobResult = {
  allApplied?: boolean;
  actions?: { kind?: string; message?: string }[];
};
type SignOptions = Parameters<typeof signActionV2>[0];
export type Publisher = {
  token: string;
  address: string;
  key: string;
  signer: SignOptions["signer"];
  sign: SignOptions["sign"];
};

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

// ── The publisher ───────────────────────────────────────────────────────────

const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** The did:key of a P-256 public key, as Renown names an app key. */
function didOf(jwk: { x?: string; y?: string }): string {
  const x = Buffer.from(jwk.x ?? "", "base64url");
  const y = Buffer.from(jwk.y ?? "", "base64url");
  const bytes = Buffer.concat([
    Buffer.from([0x80, 0x24, y[31] & 1 ? 0x03 : 0x02]),
    x,
  ]);
  // The first byte is never zero, so base58btc needs no leading "1".
  let value = BigInt(`0x${bytes.toString("hex")}`);
  let text = "";
  while (value > 0n) {
    text = BASE58[Number(value % 58n)] + text;
    value /= 58n;
  }
  return `did:key:z${text}`;
}

/**
 * The publisher from the key's text: the contents of its `.ph/.keypair.json`
 * and `.ph/.renown.json` merged into one JSON object. The bearer token is made
 * the way `ph access-token` makes one, good for an hour. Errors never repeat
 * the key's text.
 */
export function publisherFrom(text: string, now = Date.now()): Publisher {
  let saved: SavedKey;
  try {
    saved = JSON.parse(text) as SavedKey;
  } catch {
    throw new Error(`${KEY_NAME} is not valid JSON.`);
  }
  let privateKey: KeyObject;
  let did: string;
  try {
    privateKey = createPrivateKey({
      key: saved?.keyPair?.privateKey as JsonWebKeyInput["key"],
      format: "jwk",
    });
    // From the private half, so a public key pasted beside it can't name another identity.
    const jwk = createPublicKey(privateKey).export({ format: "jwk" });
    if (jwk.crv !== "P-256") throw new Error("not P-256");
    did = didOf(jwk);
  } catch {
    throw new Error(`${KEY_NAME} holds no P-256 private key under "keyPair".`);
  }
  const user = saved?.user;
  if (
    typeof user?.address !== "string" ||
    typeof user.networkId !== "string" ||
    typeof user.chainId !== "number"
  ) {
    throw new Error(
      `${KEY_NAME} holds no Renown login under "user": merge the publisher's .ph/.renown.json into it.`,
    );
  }
  const expires = Date.parse(user.credential?.expirationDate ?? "");
  if (Number.isFinite(expires) && expires <= now) {
    throw new Error(
      `the publisher's Renown login expired on ${new Date(expires).toISOString().slice(0, 10)}. Run \`ph login\` as the publisher and put the new login in ${KEY_NAME}.`,
    );
  }
  const identity = {
    address: user.address,
    networkId: user.networkId,
    chainId: user.chainId,
  };
  const es256 = (message: Uint8Array) =>
    sign("sha256", message, { key: privateKey, dsaEncoding: "ieee-p1363" });
  const part = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${part({ alg: "ES256", typ: "JWT" })}.${part({
    exp: Math.floor(now / 1000) + 3600,
    vc: {
      "@context": ["https://www.w3.org/2018/credentials/v1"],
      type: ["VerifiableCredential"],
      credentialSubject: identity,
    },
    sub: did,
    iss: did,
  })}`;
  return {
    token: `${unsigned}.${es256(Buffer.from(unsigned)).toString("base64url")}`,
    address: identity.address.toLowerCase(),
    key: did,
    signer: { user: identity, app: { name: "ph-cli", key: did } },
    sign: (message) => Promise.resolve(new Uint8Array(es256(message))),
  };
}

// ── The Switchboard ─────────────────────────────────────────────────────────

/** A GraphQL caller that signs in as the publisher. */
export function client(url: string, token: string): Gql {
  return async <T>(query: string, variables: Record<string, unknown> = {}) => {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(60_000),
    });
    const body = (await response.json().catch(() => undefined)) as
      | { data?: unknown; errors?: { message: string }[] }
      | undefined;
    if (body?.errors?.length)
      throw new Error(body.errors.map((e) => e.message).join("; "));
    if (!response.ok || body === undefined)
      throw new Error(`HTTP ${response.status} from ${url}`);
    return body.data as T;
  };
}

/** Refuses a publisher who is the Switchboard: a run could then not be told from the server's own writes. */
async function assertNotSwitchboard(
  gql: Gql,
  publisher: Publisher,
): Promise<void> {
  const data = await gql<
    Runtime<{
      reactorIdentity?: { address?: string | null; key?: string | null } | null;
    }>
  >(`{ workflowRuntime { reactorIdentity { address key } } }`);
  const server = data?.workflowRuntime?.reactorIdentity;
  if (!server?.key) {
    throw new Error(
      "the Switchboard does not say which identity it signs with, so the publisher cannot be told from it.",
    );
  }
  if (
    server.key === publisher.key ||
    server.address?.toLowerCase() === publisher.address
  ) {
    throw new Error(
      `${KEY_NAME} is the Switchboard's own identity. Give the publisher a Renown account and keypair of its own.`,
    );
  }
}

/** Each piece's version on this Switchboard; waits for the vault's own piece, which loads after the subgraphs. */
async function pieceVersions(
  gql: Gql,
  waitMs: number,
): Promise<Map<string, string>> {
  const until = Date.now() + waitMs;
  for (;;) {
    const versions = new Map<string, string>();
    let last: unknown;
    for (const name of PIECES) {
      try {
        const data = await gql<
          Runtime<{ pieceActions?: { version?: unknown } | null }>
        >(
          `query($name: String!) { workflowRuntime { pieceActions(packageName: $name) } }`,
          { name },
        );
        const version = data?.workflowRuntime?.pieceActions?.version;
        if (typeof version === "string" && version !== "")
          versions.set(name, version);
      } catch (error) {
        last = error;
      }
    }
    if (versions.size === PIECES.length) return versions;
    if (Date.now() >= until) {
      const missing = PIECES.filter((name) => !versions.has(name)).join(", ");
      throw new Error(
        `the workflow runtime has not loaded ${missing}${last === undefined ? "" : ` (${messageOf(last)})`}.`,
      );
    }
    await wait(2_000);
  }
}

async function readState<T>(gql: Gql, id: string): Promise<T> {
  const data = await gql<DocumentAnswer<{ state: { global: T } }>>(
    `query($id: String!) { document(idOrSlug: $id) { document { state } } }`,
    { id },
  );
  return data.document.document.state.global;
}

/** The ids of every workflow in every Workflow Studio drive the publisher may read. */
async function workflowIds(gql: Gql): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | undefined;
  // A cap, so a Switchboard that keeps answering "more" can't hold this up.
  for (let page = 0; page < 50; page += 1) {
    const data = await gql<{
      findDocuments: {
        items: { id: string; preferredEditor: string | null }[];
        hasNextPage: boolean;
        cursor?: string | null;
      };
    }>(
      `query($cursor: String) { findDocuments(search: { type: "powerhouse/document-drive" }, paging: { limit: 100, cursor: $cursor }) { items { id preferredEditor } hasNextPage cursor } }`,
      { cursor },
    );
    for (const drive of data.findDocuments.items) {
      if (drive.preferredEditor !== "workflow-studio") continue;
      const nodes =
        (
          await readState<{ nodes?: { id: string; documentType?: string }[] }>(
            gql,
            drive.id,
          )
        ).nodes ?? [];
      ids.push(
        ...nodes
          .filter((n) => n.documentType === "powerhouse/workflow")
          .map((n) => n.id),
      );
    }
    if (!data.findDocuments.hasNextPage || !data.findDocuments.cursor) break;
    cursor = data.findDocuments.cursor;
  }
  return [...new Set(ids)];
}

/** Who signed the workflow's latest publish, in lower case; null when nobody did. */
async function lastPublisher(gql: Gql, id: string): Promise<string | null> {
  let last: string | null = null;
  let cursor: string | undefined;
  for (let page = 0; page < 50; page += 1) {
    const data = await gql<
      DocumentAnswer<{
        operations: {
          items: {
            action: {
              context?: {
                signer?: { user?: { address?: string } | null } | null;
              } | null;
            };
          }[];
          hasNextPage: boolean;
          cursor?: string | null;
        };
      }>
    >(
      `query($id: String!, $cursor: String) { document(idOrSlug: $id) { document { operations(filter: { scopes: ["global"], actionTypes: ["PUBLISH_WORKFLOW"] }, paging: { limit: 100, cursor: $cursor }) { items { action { context { signer { user { address } } } } } hasNextPage cursor } } } }`,
      { id, cursor },
    );
    const operations = data.document.document.operations;
    for (const item of operations.items)
      last = item.action.context?.signer?.user?.address?.toLowerCase() || null;
    if (!operations.hasNextPage || !operations.cursor) return last;
    cursor = operations.cursor;
  }
  throw new Error("it has too many publishes to find the latest one");
}

/** Dispatches the operations as one job, each signed by the publisher, and fails unless all of them applied. */
async function dispatch(
  gql: Gql,
  id: string,
  ops: Op[],
  publisher: Publisher,
): Promise<void> {
  const start = Date.now();
  const actions = [];
  for (const [index, op] of ops.entries()) {
    // The reactor orders a batch by timestamp, so the actions are a millisecond apart.
    const action = {
      ...op,
      id: randomUUID(),
      scope: "global",
      timestampUtcMs: new Date(start + index).toISOString(),
    };
    const signature = await signActionV2({
      action,
      target: actionSigningTarget(action, id, "main"),
      signer: publisher.signer,
      sign: publisher.sign,
      previousStateHash: "",
    });
    actions.push({
      ...action,
      context: {
        signer: {
          ...actionSignerIdentity(publisher.signer),
          signatures: [serializeSignature(signature)],
        },
      },
    });
  }
  const data = await gql<{
    executeBatch: {
      jobs: {
        job: {
          status: string;
          error?: string | null;
          result?: JobResult | string | null;
        };
      }[];
    };
  }>(
    `mutation($jobs: [ExecutionJobInput!]!) { executeBatch(jobs: $jobs) { jobs { job { status result error } } } }`,
    {
      jobs: [
        {
          key: "update",
          documentIdOrSlug: id,
          scope: "global",
          branch: "main",
          actions,
          dependsOn: [],
        },
      ],
    },
  );
  const job = data.executeBatch.jobs.at(0)?.job;
  const result =
    typeof job?.result === "string"
      ? (JSON.parse(job.result) as JobResult)
      : job?.result;
  if (!job || job.status === "FAILED" || result?.allApplied !== true) {
    const refused = (result?.actions ?? [])
      .filter((a) => a.kind !== "applied")
      .map((a) => a.message ?? a.kind);
    throw new Error(
      [job?.error, ...refused].filter(Boolean).join("; ") ||
        "the Switchboard did not apply the update",
    );
  }
}

// ── The plan for one workflow ───────────────────────────────────────────────

/** What a workflow does, without versions, test results and layout, to tell an edit from an update. */
function meaning(definition: Definition): string {
  const ignored = new Set([
    "pieceVersion",
    "lastTest",
    "updatedAt",
    "position",
  ]);
  const clean = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(clean);
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, v]) => v !== null && v !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([k, v]) => [k, clean(v)]),
    );
  };
  // A block's bookkeeping sits on the block; a key of that name inside its config is the author's.
  const block = (b: Block) =>
    clean(
      Object.fromEntries(
        Object.entries(b).filter(([key]) => !ignored.has(key)),
      ),
    );
  return JSON.stringify([
    definition.trigger ? block(definition.trigger) : null,
    (definition.steps ?? []).map(block),
    clean(definition.edges ?? []),
    clean(definition.variables ?? []),
    clean(definition.policy ?? null),
  ]);
}

const blocksOf = (d: Definition | null | undefined): Block[] => [
  ...(d?.trigger ? [d.trigger] : []),
  ...(d?.steps ?? []),
];

/** True for a workflow this looks after: one that uses the vault's piece and is no other app's. */
export function isVaultWorkflow(state: WorkflowState): boolean {
  return (
    !state.managedBy &&
    [...blocksOf(state), ...blocksOf(state.published)].some(
      (b) => b.pieceName === VAULT_PIECE,
    )
  );
}

/**
 * The operations that bring a workflow up to date: none when it already is,
 * "edited" when its draft holds edits nobody published, which an update would
 * publish along with it.
 */
export function updateOps(
  state: WorkflowState,
  versions: ReadonlyMap<string, string>,
  options: { publishAgain: boolean; publishedAt: string },
): Op[] | "edited" {
  if (!state.published) return [];
  const target = (block: Block) =>
    versions.get(block.pieceName ?? "") ?? block.pieceVersion;
  const stale = (block: Block) => target(block) !== block.pieceVersion;
  if (
    !options.publishAgain &&
    ![...blocksOf(state), ...blocksOf(state.published)].some(stale)
  )
    return [];
  if (meaning(state) !== meaning(state.published)) return "edited";
  return [
    ...(state.trigger && stale(state.trigger)
      ? [
          {
            type: "SET_TRIGGER_PIECE_VERSION",
            input: { pieceVersion: target(state.trigger) },
          },
        ]
      : []),
    ...(state.steps ?? []).filter(stale).map((step) => ({
      type: "UPDATE_STEP",
      input: { id: step.id, pieceVersion: target(step) },
    })),
    { type: "PUBLISH_WORKFLOW", input: { publishedAt: options.publishedAt } },
  ];
}

// ── The run ─────────────────────────────────────────────────────────────────

export type UpdateResult = {
  updated: string[];
  current: string[];
  held: string[];
  failed: string[];
};

/** Brings every vault workflow on a Switchboard up to date. `dryRun` only says what it would do. */
export async function updateVaultWorkflows(options: {
  gql: Gql;
  publisher: Publisher;
  log: (line: string) => void;
  waitMs?: number;
  dryRun?: boolean;
}): Promise<UpdateResult> {
  const { gql, publisher, log, waitMs = 180_000, dryRun = false } = options;
  const versions = await pieceVersions(gql, waitMs);
  await assertNotSwitchboard(gql, publisher);
  const result: UpdateResult = {
    updated: [],
    current: [],
    held: [],
    failed: [],
  };
  for (const id of await workflowIds(gql)) {
    let name = id;
    try {
      const state = await readState<WorkflowState>(gql, id);
      name = state.name || id;
      if (!isVaultWorkflow(state)) continue;
      const signedBy = state.published ? await lastPublisher(gql, id) : null;
      const ops = updateOps(state, versions, {
        publishAgain: signedBy !== publisher.address,
        publishedAt: new Date().toISOString(),
      });
      if (ops === "edited") {
        result.held.push(name);
        log(
          `${TAG} "${name}" was left as it is: it has edits that nobody published. Publish or undo them, then restart the Switchboard.`,
        );
      } else if (ops.length === 0) {
        result.current.push(name);
      } else {
        if (!dryRun) await dispatch(gql, id, ops, publisher);
        result.updated.push(name);
        log(
          `${TAG} ${dryRun ? "would publish" : "published"} "${name}" as ${publisher.address}: ${ops.map((op) => op.type).join(", ")}`,
        );
      }
    } catch (error) {
      result.failed.push(name);
      log(`${TAG} could not update "${name}": ${messageOf(error)}`);
    }
  }
  log(
    `${TAG} knowledge vault piece ${versions.get(VAULT_PIECE)}: ${result.updated.length} updated, ${result.current.length} already up to date, ${result.held.length} left as they are, ${result.failed.length} failed.`,
  );
  return result;
}

// ── At start ────────────────────────────────────────────────────────────────

/** Set once this ran in the process, so a second instance of the subgraph doesn't run it again. */
export const STARTED = Symbol.for("knowledge-note.workflow-updates-started");

/** Where this Switchboard may be reached: this machine at PORT, then its PUBLIC_URL, both under BASE_PATH. */
export function ownGraphqlUrls(env: NodeJS.ProcessEnv): string[] {
  const base = (env.BASE_PATH ?? "").trim().replace(/^\/+|\/+$/g, "");
  const origins: string[] = [];
  const port = (env.PORT ?? "").trim();
  if (/^\d+$/.test(port)) origins.push(`http://127.0.0.1:${port}`);
  const given = (env.PUBLIC_URL ?? "").trim();
  const url = /^https?:\/\//i.test(given) ? given : `https://${given}`;
  if (given !== "" && URL.canParse(url)) origins.push(new URL(url).origin);
  return origins.map(
    (origin) => `${origin}${base === "" ? "" : `/${base}`}/graphql`,
  );
}

/** The first address that answers. A 5xx is the proxy in front of a Switchboard that is still starting. */
async function firstAnswer(
  urls: string[],
  waitMs = 10 * 60_000,
): Promise<string> {
  const until = Date.now() + waitMs;
  while (Date.now() < until) {
    for (const url of urls) {
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ query: "{ __typename }" }),
          signal: AbortSignal.timeout(10_000),
        });
        if (response.status < 500) return url;
      } catch {
        // Not listening yet.
      }
    }
    await wait(5_000);
  }
  throw new Error(`nothing answered at ${urls.join(" or ")}. Set PUBLIC_URL.`);
}

/**
 * Starts the update when this Switchboard holds the publisher's key; null when
 * it does not start. Never holds up or fails the start: a problem is logged.
 */
export function startWorkflowUpdates(
  options: {
    env?: NodeJS.ProcessEnv;
    log?: (line: string) => void;
    answer?: (urls: string[]) => Promise<string>;
    connect?: (url: string, token: string) => Gql;
    marks?: Record<symbol, unknown>;
  } = {},
): Promise<void> | null {
  const {
    env = process.env,
    log = (line: string) => console.info(line),
    answer = firstAnswer,
    connect = client,
  } = options;
  const marks: Record<symbol, unknown> = options.marks ?? globalThis;
  const text = (env[KEY_NAME] ?? "").trim();
  if (text === "" || marks[STARTED] === true) return null;
  marks[STARTED] = true;
  return (async () => {
    const urls = ownGraphqlUrls(env);
    if (urls.length === 0)
      throw new Error(
        "this Switchboard's address isn't known. Set PUBLIC_URL.",
      );
    publisherFrom(text); // An unusable key is reported at once, not after the wait.
    const url = await answer(urls);
    const publisher = publisherFrom(text);
    await updateVaultWorkflows({
      gql: connect(url, publisher.token),
      publisher,
      log,
    });
  })().catch((error: unknown) =>
    log(`${TAG} the workflows were not updated: ${messageOf(error)}`),
  );
}
