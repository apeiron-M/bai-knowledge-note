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
 * Writes go through the vault's `GraphQLReactorClient`
 * (`vault-client.ts`), which signs every action as the signed-in user.
 * Powerhouse 6.4 refuses a caller's write that nobody signed, which is
 * what the raw GraphQL mutations these helpers used to send were. A host
 * that runs its own engine (the browser playground) declares
 * `documents` and takes the writes itself.
 *
 * Every mutation ends by announcing itself on the window event the
 * `GraphQLClientDocumentCache` listens for, so any open editor showing
 * the document refetches.
 */
import type { GraphQLReactorClient } from "@powerhousedao/reactor-browser";
import { authedGraphQLFetch } from "./authed-fetch.js";
import { getHostConfig } from "./host-config.js";
import { notify, notifyGraphQLError, notifyRequestError } from "./notify.js";
import { resolveReactorEndpoint } from "./subgraph-endpoint.js";
import { toEnvelopes } from "./action-envelope.js";
import { vaultWriteClient } from "./vault-client.js";

/** Reactor read/mutate endpoint (`/graphql/r`) for the current host. */
export function resolveReactorReadEndpoint(): string {
  return `${resolveReactorEndpoint()}/r`;
}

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
    const error = new Error(`HTTP ${res.status} from ${endpoint}`);
    console.error("[vault] request failed:", error);
    notify(
      "error",
      res.status === 401 ? "You are signed out" : "We couldn't reach your vault",
      res.status === 401
        ? "Sign in again to continue."
        : "Please try again in a moment.",
    );
    throw error;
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
 * Runs a write on the vault's Switchboard client and reports a failure
 * before it propagates: callers largely swallow the rejection, which is how
 * a permissions refusal became a devtools-only event. A request the client
 * already reported is the same notice again, and notices are deduplicated.
 */
async function writeThroughClient<T>(
  write: (client: GraphQLReactorClient) => Promise<T>,
): Promise<T> {
  try {
    return await write(vaultWriteClient());
  } catch (err) {
    notifyRequestError(err);
    throw err;
  }
}

/** Applies `actions` to one document and waits until a read sees them. */
async function executeOnClient(
  client: GraphQLReactorClient,
  documentId: string,
  actions: VaultAction[],
): Promise<void> {
  const handle = await client.write.execute(documentId, "main", toEnvelopes(actions));
  await handle.readable;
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
 * Apply a batch of actions to one document on the server, in the order
 * given. A batch of two or more is signed against the document's own
 * reducer, so it must stay in one scope and hold no relationship, create,
 * delete or upgrade action (reactor-browser's `prepareSignedActions`).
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
  await writeThroughClient((client) => executeOnClient(client, documentId, actions));
  announceDocumentMutation(documentId);
}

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

/**
 * Create a fully-materialised document on the server — header, initial
 * state AND drive node — then optionally move it into a folder.
 *
 * The draft comes from the client's `newDocument`, which takes the model
 * from the vault's own modules and the protocol versions from the
 * Switchboard. Created under the drive, it gets its node at the drive's
 * root: on 6.3 the Switchboard's `createDocument` adds it, on 6.4 the
 * client signs the create and the node itself. A folder is then a signed
 * MOVE_NODE on the drive.
 */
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
  const newId = await writeThroughClient(async (client) => {
    const draft = await client.newDocument(options.documentType, {
      name: options.name,
      parentIdentifier: options.driveId,
    });
    const handle = await client.write.create(draft, options.driveId);
    await handle.readable;
    return handle.documentId;
  });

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
    const targetParentFolder = parentFolderId;
    await writeThroughClient((client) =>
      executeOnClient(client, options.driveId, [
        { type: "MOVE_NODE", scope: "global", input: { srcFolder: newId, targetParentFolder } },
      ]),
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
  await writeThroughClient((client) =>
    executeOnClient(client, options.driveId, [
      {
        type: "ADD_FOLDER",
        scope: "global",
        input: { id, name: options.name, parentFolder: options.parentFolderId ?? null },
      },
    ]),
  );
  announceDocumentMutation(options.driveId);
  return id;
}

/**
 * Delete a document server-side, with its drive node: the Switchboard's
 * `deleteDocument` removes a drive's file through the drive. On 6.4 the
 * client sends the delete signed (`signedDelete`).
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
  await writeThroughClient(async (client) => {
    await (await client.write.deleteDocument(documentId)).readable;
  });
  announceDocumentDeleted(documentId);
  // The drive DID change — its node list lost an entry — so that stays a
  // mutation.
  if (driveId) announceDocumentMutation(driveId);
}
