/**
 * Bringing a vault's index up to date from its documents.
 *
 * To the host, each version of this package is a new processor. Started from
 * the beginning, it read the log of the whole Switchboard, every app's, after
 * every update, and went back through every old state of every note. It starts
 * at the present instead, and what happened while no version was running is
 * found here: the documents say how many operations they have, `graph_heads`
 * says how many the index has taken in, and only where the two differ is a
 * document read.
 */
import type { OperationWithContext } from "@powerhousedao/shared/document-model";
import type { Kysely } from "kysely";
import { heldDocuments, type RelationshipIndex } from "./containment.js";
import { PROJECTION_VERSION } from "./heads.js";
import { isIndexedDocumentType } from "./project.js";
import type { DB, GraphHead } from "./schema.js";
import { SOURCE_DOCUMENT_TYPE, SOURCE_ROW_VERSION } from "./source-timeline.js";

export type StoredDocument = {
  header: {
    id: string;
    documentType: string;
    createdAtUtcIso?: string;
    lastModifiedAtUtcIso?: string;
    /** The next operation index of each scope. */
    revision?: Record<string, number>;
  };
  state: { global?: Record<string, unknown> };
};

export type StoredOperation = OperationWithContext["operation"];

/** The reads of the host's client that the catch-up needs. */
type DocumentClient = {
  getMany(
    ids: string[],
    view?: { branch?: string; scopes?: string[] },
  ): Promise<unknown>;
  getOperations(
    id: string,
    view?: { branch?: string; scopes?: string[] },
    filter?: { sinceRevision?: number },
    paging?: { cursor: string; limit: number },
  ): Promise<unknown>;
};

const OPERATIONS_PAGE = 500;
/** Headers read at once. Between two batches everything else gets its turn. */
const HEADERS = 100;

export class DocumentSource {
  constructor(
    private readonly client: DocumentClient,
    readonly index: RelationshipIndex,
  ) {}

  /** The documents as they are now; the ones that are gone are missing. */
  async documents(ids: string[]): Promise<StoredDocument[]> {
    return (await this.client.getMany(ids, {
      branch: "main",
    })) as StoredDocument[];
  }

  /** The same without what they say: their type and how many operations they have. */
  async headers(ids: string[]): Promise<StoredDocument["header"][]> {
    const documents = (await this.client.getMany(ids, {
      branch: "main",
      scopes: ["document"],
    })) as StoredDocument[];
    return documents.map(({ header }) => header);
  }

  /** The operations of one scope from `head` on, in their order. */
  async operations(
    id: string,
    scope: "global" | "document",
    head: number,
  ): Promise<StoredOperation[]> {
    const out: StoredOperation[] = [];
    let cursor = "";
    do {
      const page = (await this.client.getOperations(
        id,
        { branch: "main", scopes: [scope] },
        { sinceRevision: head },
        { cursor, limit: OPERATIONS_PAGE },
      )) as { results: StoredOperation[]; nextCursor?: string };
      out.push(...page.results.filter((operation) => operation.index >= head));
      cursor = page.nextCursor ?? "";
    } while (cursor);
    return out;
  }
}

/** What the index does with a document that it is behind on, or that is gone. */
export type CatchUpTarget = {
  bringUpToDate(documentId: string): Promise<void>;
  bringDriveUpToDate(revision: number): Promise<void>;
  forget(documentId: string): Promise<void>;
};

type IndexedRows = {
  heads: Map<string, GraphHead>;
  nodes: Map<string, string>;
  sources: Map<string, number>;
};

async function indexedRows(db: Kysely<DB>): Promise<IndexedRows> {
  const [heads, nodes, sources] = await Promise.all([
    db.selectFrom("graph_heads").selectAll().execute(),
    db
      .selectFrom("graph_nodes")
      .select(["document_id", "updated_at"])
      .execute(),
    db.selectFrom("graph_sources").select(["document_id", "version"]).execute(),
  ]);
  return {
    heads: new Map(heads.map((row) => [row.document_id, row])),
    nodes: new Map(nodes.map((row) => [row.document_id, row.updated_at])),
    sources: new Map(sources.map((row) => [row.document_id, row.version])),
  };
}

/** Does the index lack anything of this document? */
function isBehind(
  { id, documentType, revision }: StoredDocument["header"],
  rows: IndexedRows,
): boolean {
  const head = rows.heads.get(id);
  if (
    head?.projection !== PROJECTION_VERSION ||
    head.global_head < (revision?.global ?? 0)
  )
    return true;
  if (documentType === SOURCE_DOCUMENT_TYPE)
    return rows.sources.get(id) !== SOURCE_ROW_VERSION;
  return (
    head.document_head < (revision?.document ?? 0) ||
    rows.nodes.get(id) !== head.state_at
  );
}

const breath = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export type CatchUpResult = {
  documents: number;
  behind: number;
  gone: number;
  /** Indexed by an earlier version, but no drive holds them: nothing keeps their rows up to date. */
  unheld: number;
};

/**
 * Compares every document the drive holds with the index, once. A document
 * that fails doesn't stop the others; the error at the end names them all.
 */
export async function catchUp(
  db: Kysely<DB>,
  source: DocumentSource,
  target: CatchUpTarget,
  driveId: string,
  active: () => boolean = () => true,
): Promise<CatchUpResult> {
  const failures: string[] = [];
  const attempt = async (id: string, work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (error) {
      failures.push(`${id}: ${messageOf(error)}`);
    }
  };

  // The rows before the documents: one that is made meanwhile isn't taken for gone.
  const rows = await indexedRows(db);
  const held = await heldDocuments(source.index, driveId);
  const result: CatchUpResult = {
    documents: held.size,
    behind: 0,
    gone: 0,
    unheld: 0,
  };

  const [drive] = await source.headers([driveId]);
  const driveRevision = drive?.revision?.document ?? 0;
  if ((rows.heads.get(driveId)?.document_head ?? 0) < driveRevision) {
    await attempt(driveId, () => target.bringDriveUpToDate(driveRevision));
  }

  // A document taken out of the tree by itself keeps the drive's edge. The tree
  // is only asked about what the index doesn't know, so it can take away, not add.
  let tree: Promise<Set<string> | null> | undefined;
  const isLeftOut = async (id: string) => {
    // Not by its head: a version older than the heads leaves it behind.
    if (rows.nodes.has(id) || rows.sources.has(id)) return false;
    tree ??= source.documents([driveId]).then(([document]) => {
      const nodes = document?.state.global?.nodes;
      return Array.isArray(nodes)
        ? new Set((nodes as { id: string }[]).map((node) => node.id))
        : null;
    });
    const listed = await tree;
    return listed !== null && !listed.has(id);
  };

  const ids = [...held];
  for (let i = 0; i < ids.length && active(); i += HEADERS) {
    const batch = ids.slice(i, i + HEADERS);
    await attempt(batch[0], async () => {
      const headers = await source.headers(batch);
      // Deleted, with the drive's edge to it left behind: reading it again removes its rows.
      const there = new Set(headers.map(({ id }) => id));
      for (const id of batch) {
        if (there.has(id) || !(rows.nodes.has(id) || rows.sources.has(id))) continue;
        result.gone += 1;
        await attempt(id, () => target.bringUpToDate(id));
      }
      for (const header of headers) {
        if (!active()) return;
        if (
          header.documentType !== SOURCE_DOCUMENT_TYPE &&
          !isIndexedDocumentType(header.documentType)
        )
          continue;
        if (!isBehind(header, rows) || (await isLeftOut(header.id))) continue;
        result.behind += 1;
        await attempt(header.id, () => target.bringUpToDate(header.id));
        await breath();
      }
    });
    await breath();
  }

  for (const id of new Set([...rows.nodes.keys(), ...rows.sources.keys()])) {
    if (held.has(id) || !active()) continue;
    await attempt(id, async () => {
      const containers = (
        await source.index.getIncoming(id, ["child"])
      ).results.map((edge) => edge.sourceId);
      if (containers.includes(driveId)) return target.bringUpToDate(id);
      // In no drive at all, but there: made by a batch that wrote only the tree.
      if (containers.length === 0 && (await source.headers([id])).length > 0) {
        result.unheld += 1;
        return;
      }
      result.gone += 1;
      await target.forget(id);
    });
  }

  if (failures.length > 0) {
    throw new Error(
      `${failures.length} document(s) could not be read:\n${failures.slice(0, 10).join("\n")}`,
    );
  }
  return result;
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const RETRY_MS = 5_000;
const LONGEST_RETRY_MS = 60 * 60_000;

export type Recovery = {
  /** One run now. It reports its failure, and comes back by itself after one. */
  run: () => Promise<void>;
  /** A run a little later, for something that failed elsewhere. */
  retry: () => void;
};

/** The vaults of a Switchboard follow one another: each keeps the database busy for a while. */
let queue: Promise<unknown> = Promise.resolve();

/** Work that comes back by itself while it fails: after five seconds first, then later and later. */
export function recovery(
  what: string,
  task: () => Promise<void>,
  active: () => boolean,
): Recovery {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wait = RETRY_MS;
  const retry = () => {
    if (timer || !active()) return;
    timer = setTimeout(() => {
      timer = undefined;
      if (active()) run().catch(() => undefined);
    }, wait);
    // Not one that keeps a process alive.
    if (typeof timer === "object") timer.unref();
    wait = Math.min(wait * 2, LONGEST_RETRY_MS);
  };
  const run = async () => {
    const turn = queue.then(task, task);
    queue = turn.catch(() => undefined);
    try {
      await turn;
      wait = RETRY_MS;
    } catch (error) {
      console.warn(`${what} failed: ${messageOf(error)}`);
      retry();
      throw error;
    }
  };
  return { run, retry };
}
