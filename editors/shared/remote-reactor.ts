/**
 * Direct GraphQL reads/writes against the Switchboard reactor.
 *
 * The vault is a server-authoritative app: its 1,500+ documents are
 * written by agents against the reactor and read back through the
 * `knowledgeGraph` subgraph. Replicating the whole drive into the
 * browser reactor is what these helpers replace — a fresh sync of this
 * vault serialises past Chrome's 127 MiB-per-IndexedDB-value cap, so
 * the local replica can never durably finish loading (measured: 1,012
 * failed persists and ~40k `Document not found` warnings in 16 minutes
 * on a clean profile).
 *
 * Writes here use the same two GraphQL surfaces the (extensively
 * proven) `scripts/drive-sync/lib/gql.py` uses:
 *
 *  - `/graphql`   — namespaced `createDocument` (e.g. `Source {
 *    createDocument }`), the only path that materialises header +
 *    initial state + drive node in one call.
 *  - `/graphql/r` — `execute` / `deleteDocument`.
 *
 * Every mutation ends by announcing itself on the window event the
 * `GraphQLClientDocumentCache` listens for, so any open editor showing
 * the document refetches.
 */
import { authedGraphQLFetch } from "./authed-fetch.js";
import { getHostConfig } from "./host-config.js";
import { notify, notifyGraphQLError } from "./notify.js";
import { resolveReactorEndpoint } from "./subgraph-endpoint.js";

/** Reactor read/mutate endpoint (`/graphql/r`) for the current host. */
export function resolveReactorReadEndpoint(): string {
  return `${resolveReactorEndpoint()}/r`;
}

/**
 * GraphQL namespace per document type on the supergraph, verified by
 * introspection against the running reactor. `bai/wbs` is the one
 * non-obvious mapping — the model's name is "Work Breakdown Structure".
 */
const NAMESPACE_BY_TYPE: Record<string, string> = {
  "bai/knowledge-note": "KnowledgeNote",
  "bai/moc": "Moc",
  "bai/source": "Source",
  "bai/pipeline-queue": "PipelineQueue",
  "bai/health-report": "HealthReport",
  "bai/vault-config": "VaultConfig",
  "bai/observation": "Observation",
  "bai/tension": "Tension",
  "bai/derivation": "Derivation",
  "bai/research-claim": "ResearchClaim",
  "bai/wbs": "WorkBreakdownStructure",
  // the supergraph namespaces the SoW model by its model name (ScopeOfWorkMutations)
  "powerhouse/scopeofwork": "ScopeOfWork",
};

type GraphQLResponse<T> = {
  data?: T;
  errors?: { message?: string }[];
};

async function gqlRequest<T>(
  endpoint: string,
  query: string,
  variables: Record<string, unknown>,
): Promise<T> {
  const res = await authedGraphQLFetch(endpoint, { query, variables });
  if (!res.ok) {
    notify(
      "error",
      res.status === 401 ? "You are signed out" : "The Switchboard is unreachable",
      res.status === 401
        ? "Sign in again to continue — your session or credential has expired."
        : `HTTP ${res.status} from ${endpoint}`,
    );
    throw new Error(`HTTP ${res.status} from ${endpoint}`);
  }
  const json = (await res.json()) as GraphQLResponse<T>;
  if (json.errors?.length) {
    // Surface it before throwing: callers largely swallow the rejection, which
    // is how a permissions refusal became a devtools-only event.
    notifyGraphQLError(json.errors.map((e) => e.message ?? "?"));
    throw new Error(json.errors.map((e) => e.message ?? "?").join("; "));
  }
  if (!json.data) throw new Error("GraphQL response carried no data");
  return json.data;
}

export type VaultAction = {
  type: string;
  input: Record<string, unknown>;
  scope?: string;
};

/**
 * Fill in the envelope fields an `ActionInput` requires but callers
 * shouldn't have to invent. An action persisted without an `id` breaks
 * the sync stream for every client (non-nullable `Action.id`), which is
 * exactly the incident the Python tooling guards against — keep the two
 * implementations in lockstep.
 */
function toEnvelope(action: VaultAction): Record<string, unknown> {
  return {
    id: crypto.randomUUID(),
    timestampUtcMs: new Date().toISOString(),
    scope: action.scope ?? "global",
    type: action.type,
    input: action.input,
  };
}

/**
 * Tell the GraphQL document cache (and through it, any open editor)
 * that a document changed server-side. Uses the exact window events
 * `GraphQLClientDocumentCache` subscribes to.
 */
export function announceDocumentMutation(identifier: string): void {
  window.dispatchEvent(
    new CustomEvent("MutateDocument", { detail: { identifier } }),
  );
}

/**
 * Announce that a document is GONE, which is not the same as changed.
 *
 * A mutation means "read it again"; a delete means "stop reading it". Sent
 * as its own event because the id lists views poll come from the drive
 * tree, and until that refreshes a deleted document is still requested on
 * every tick — each one answered `Document not found`, logged by the
 * reactor and toasted at the user.
 *
 * An event rather than a direct call: this module is shared, and the cache
 * that acts on it belongs to the vault editor.
 */
export function announceDocumentDeleted(identifier: string): void {
  window.dispatchEvent(
    new CustomEvent("DeleteDocument", { detail: { identifier } }),
  );
}

/**
 * Apply a batch of actions to one document on the server. The reactor
 * commits the whole batch or rolls back — no partial application.
 */
export async function mutateDocumentRemote(
  documentId: string,
  actions: VaultAction[],
): Promise<void> {
  if (actions.length === 0) return;
  const hosted = getHostConfig()?.documents;
  if (hosted) {
    await hosted.mutate(documentId, actions);
    announceDocumentMutation(documentId);
    return;
  }
  await gqlRequest(
    resolveReactorReadEndpoint(),
    // `execute`, not `mutateDocument`: that one takes untyped actions under a
    // deprecated argument name, and Powerhouse 6.3 marks it for removal.
    `mutation VaultMutate($id: String!, $actions: [ActionInput!]!) {
       execute(documentIdOrSlug: $id, actions: $actions) { id }
     }`,
    { id: documentId, actions: actions.map(toEnvelope) },
  );
  announceDocumentMutation(documentId);
}

/**
 * Create a fully-materialised document on the server — header, initial
 * state AND drive node — then optionally move it into a folder.
 * Verified empirically: the namespaced create adds the node to the
 * drive's tree, and the (documentId-filtered) sync channel delivers
 * that tree change to the local replica, so the sidebar updates without
 * any local dispatch.
 */
/**
 * Resolve a folder path like "knowledge/notes" against the SERVER's
 * drive tree. Client snapshots can lag or be mid-hydration; the server
 * tree is the truth in remote-first mode, and a create that lands in
 * the wrong folder is worse than one extra read.
 */
async function resolveFolderIdByPath(
  driveId: string,
  path: string,
): Promise<string | undefined> {
  const data = await gqlRequest<{
    document?: { document?: { state?: unknown } };
  }>(
    resolveReactorReadEndpoint(),
    `query VaultTree($id: String!) { document(idOrSlug: $id) { document { state } } }`,
    { id: driveId },
  );
  let state = data.document?.document?.state as
    | { global?: { nodes?: Array<Record<string, unknown>> } }
    | string
    | undefined;
  if (typeof state === "string") state = JSON.parse(state) as typeof state;
  const nodes = (typeof state === "object" ? state?.global?.nodes : []) ?? [];
  const folders = nodes.filter((n) => n.kind === "folder");
  const byId = new Map(folders.map((f) => [f.id as string, f]));
  for (const folder of folders) {
    const parts: string[] = [];
    let current: Record<string, unknown> | undefined = folder;
    while (current) {
      parts.unshift(current.name as string);
      current = current.parentFolder
        ? byId.get(current.parentFolder as string)
        : undefined;
    }
    if (parts.join("/") === path) return folder.id as string;
  }
  return undefined;
}

export async function createDocumentRemote(options: {
  documentType: string;
  name: string;
  driveId: string;
  parentFolderId?: string | null;
  /** Fallback: resolve this path against the server tree. */
  targetFolderPath?: string;
}): Promise<string> {
  const hosted = getHostConfig()?.documents;
  if (hosted) {
    let folderId = options.parentFolderId ?? undefined;
    if (!folderId && options.targetFolderPath) {
      folderId = await resolveFolderIdByPath(options.driveId, options.targetFolderPath).catch(() => undefined);
    }
    const id = await hosted.create({
      documentType: options.documentType,
      name: options.name,
      driveId: options.driveId,
      ...(folderId ? { parentFolderId: folderId } : {}),
    });
    announceDocumentMutation(options.driveId);
    return id;
  }
  const ns = NAMESPACE_BY_TYPE[options.documentType];
  if (!ns) {
    throw new Error(
      `No GraphQL namespace known for ${options.documentType} — cannot create remotely`,
    );
  }
  const data = await gqlRequest<
    Record<string, { createDocument?: { id?: string } }>
  >(
    resolveReactorEndpoint(),
    `mutation VaultCreate($name: String!, $parentIdentifier: String) {
       ${ns} { createDocument(name: $name, parentIdOrSlug: $parentIdentifier) { id } }
     }`,
    { name: options.name, parentIdentifier: options.driveId },
  );
  const newId = data[ns]?.createDocument?.id;
  if (!newId) throw new Error("createDocument returned no id");

  let parentFolderId = options.parentFolderId ?? undefined;
  if (!parentFolderId && options.targetFolderPath) {
    try {
      parentFolderId = await resolveFolderIdByPath(
        options.driveId,
        options.targetFolderPath,
      );
    } catch {
      // Root placement beats a failed create; the tree can be tidied.
    }
  }
  if (parentFolderId) {
    // Placement is a drive-document operation. `srcFolder` is the
    // reactor's field name for the moved node, folder or file alike.
    await gqlRequest(
      resolveReactorEndpoint(),
      `mutation VaultMove($docId: String!, $input: DocumentDrive_MoveNodeInput!) {
         DocumentDrive { moveNode(documentIdOrSlug: $docId, input: $input) { id } }
       }`,
      {
        docId: options.driveId,
        input: {
          srcFolder: newId,
          targetParentFolder: parentFolderId,
        },
      },
    );
  }
  announceDocumentMutation(options.driveId);
  return newId;
}

/**
 * Add a folder node to the drive **on the server**.
 *
 * The counterpart to `createDocumentRemote` for the other half of a
 * drive tree. reactor-browser's `addFolder` writes to the local replica,
 * which under remote-first never syncs anywhere — so vault
 * initialisation has to go through here or it produces a folder tree
 * that only exists in one browser tab.
 *
 * Unlike document creation, the node id is chosen by the caller (the
 * mutation's `input.id` is non-null), so the new id is returned straight
 * back rather than read out of the response.
 */
export async function createFolderRemote(options: {
  driveId: string;
  name: string;
  parentFolderId?: string | null;
}): Promise<string> {
  const hosted = getHostConfig()?.documents;
  if (hosted) {
    const folderId = await hosted.addFolder({
      driveId: options.driveId,
      name: options.name,
      ...(options.parentFolderId ? { parentFolderId: options.parentFolderId } : {}),
    });
    announceDocumentMutation(options.driveId);
    return folderId;
  }
  const id = crypto.randomUUID();
  await gqlRequest(
    resolveReactorEndpoint(),
    `mutation VaultAddFolder($docId: String!, $input: DocumentDrive_AddFolderInput!) {
       DocumentDrive { addFolder(documentIdOrSlug: $docId, input: $input) { id } }
     }`,
    {
      docId: options.driveId,
      input: {
        id,
        name: options.name,
        parentFolder: options.parentFolderId ?? null,
      },
    },
  );
  announceDocumentMutation(options.driveId);
  return id;
}

/**
 * Delete a document server-side. Removes both the document and its
 * drive node (verified empirically against the running reactor).
 */
export async function deleteDocumentRemote(
  documentId: string,
  driveId?: string,
): Promise<void> {
  const hosted = getHostConfig()?.documents;
  if (hosted) {
    await hosted.remove(documentId, driveId);
    announceDocumentDeleted(documentId);
    if (driveId) announceDocumentMutation(driveId);
    return;
  }
  await gqlRequest(
    resolveReactorReadEndpoint(),
    `mutation VaultDelete($id: String!) { deleteDocument(idOrSlug: $id) }`,
    { id: documentId },
  );
  announceDocumentDeleted(documentId);
  // The drive DID change — its node list lost an entry — so that stays a
  // mutation.
  if (driveId) announceDocumentMutation(driveId);
}
