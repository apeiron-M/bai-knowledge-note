/**
 * Which documents a drive holds, as the reactor itself keeps it.
 *
 * A drive's `nodes` list is written by whoever may write to the drive: anyone
 * of them can put the id of another drive's document there. The server reads
 * with its own rights, so following that list would hand them the document.
 * The containment edge (`child`) is different: the host lets nobody add one
 * without write access to the document it points at. So on the server this is
 * what decides, and the list only says where in the tree a document lies.
 */

export type RelationshipRow = {
  sourceId: string;
  targetId: string;
  relationshipType: string;
  metadata?: unknown;
};

type RelationshipPage = { results: RelationshipRow[]; nextCursor?: string };

type RelationshipRead = (
  documentId: string,
  types?: string[],
  paging?: { cursor: string; limit: number },
) => Promise<RelationshipPage>;

/** The reactor's relationship index, as far as the vault reads it. */
export type RelationshipIndex = {
  getIncoming: RelationshipRead;
  getOutgoing: RelationshipRead;
};

/** How the reactor labels its own containment relationship. */
export const CONTAINMENT_RELATIONSHIP_TYPE = "child";

/** Edges read at once. */
const PAGE = 1_000;
/** Up to this many documents are asked about one by one; for more, the drive's edges are read. */
const FEW = 20;

/**
 * The reactor's relationship index behind a client, when the client is the in-process one: on the
 * client itself (a read half) or on its `read` (the facade). Null for clients without it, which read
 * with the caller's rights.
 */
export function relationshipIndexOf(client: unknown): RelationshipIndex | null {
  const holder = client as
    | { documentIndexer?: unknown; read?: { documentIndexer?: unknown } }
    | null
    | undefined;
  for (const candidate of [
    holder?.documentIndexer,
    holder?.read?.documentIndexer,
  ]) {
    const index = candidate as Partial<RelationshipIndex> | undefined;
    if (index && typeof index.getIncoming === "function")
      return index as RelationshipIndex;
  }
  return null;
}

/** Every edge that leaves a document, of the given types. */
export async function outgoingEdges(
  index: Pick<RelationshipIndex, "getOutgoing">,
  documentId: string,
  types: readonly string[],
): Promise<RelationshipRow[]> {
  const out: RelationshipRow[] = [];
  let cursor: string | undefined = "0";
  while (cursor !== undefined) {
    const page: RelationshipPage = await index.getOutgoing(
      documentId,
      [...types],
      { cursor, limit: PAGE },
    );
    out.push(...page.results);
    cursor = page.nextCursor;
  }
  return out;
}

/** The documents that hold this one. None when it was deleted, or was never put anywhere. */
export async function containersOf(
  index: Pick<RelationshipIndex, "getIncoming">,
  documentId: string,
): Promise<string[]> {
  const page = await index.getIncoming(documentId, [
    CONTAINMENT_RELATIONSHIP_TYPE,
  ]);
  return page.results
    .filter(
      (r) =>
        (r.relationshipType ?? CONTAINMENT_RELATIONSHIP_TYPE) ===
        CONTAINMENT_RELATIONSHIP_TYPE,
    )
    .map((r) => r.sourceId);
}

/** The ids of all documents a drive holds. */
export async function heldDocuments(
  index: Pick<RelationshipIndex, "getOutgoing">,
  driveId: string,
): Promise<Set<string>> {
  return new Set(
    (await outgoingEdges(index, driveId, [CONTAINMENT_RELATIONSHIP_TYPE])).map(
      (edge) => edge.targetId,
    ),
  );
}

/**
 * Those of the listed nodes that the drive really holds. To be asked before the server reads or
 * changes a document because a drive's `nodes` list names it. `driveId` is the drive's own id, not a
 * slug. A client without the relationship index reads with the caller's rights: nothing to sort out.
 */
export async function keepHeld<T extends { id?: string }>(
  client: unknown,
  driveId: string,
  nodes: readonly T[],
): Promise<T[]> {
  const index = relationshipIndexOf(client);
  if (!index || nodes.length === 0) return [...nodes];
  if (nodes.length > FEW) {
    const held = await heldDocuments(index, driveId);
    return nodes.filter((node) => node.id !== undefined && held.has(node.id));
  }
  const answers = await Promise.all(
    nodes.map(
      async ({ id }) =>
        id !== undefined && (await containersOf(index, id)).includes(driveId),
    ),
  );
  return nodes.filter((_, i) => answers[i]);
}
