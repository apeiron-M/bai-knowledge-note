/**
 * How far the index has come in each document (`graph_heads`): the operations
 * of each scope it has taken in, and by which projection the row was made. The
 * catch-up compares this with what the documents hold.
 */
import type { Kysely } from "kysely";
import type { DB, GraphHead } from "./schema.js";

/**
 * Raise this when `project.ts` or `sourceRowOf` makes other rows of the same
 * state: the next start then reads every document of the vault once.
 */
export const PROJECTION_VERSION = 1;

/** The operations of one document in one delivery: `[from, to)` in each scope. */
export type HeadRun = {
  global?: [from: number, to: number];
  document?: [from: number, to: number];
  /** `graph_nodes.updated_at` as this delivery wrote it. */
  stateAt?: string;
};

export function noteOperation(
  runs: Map<string, HeadRun>,
  documentId: string,
  scope: string | undefined,
  index: number,
): void {
  if (scope !== "global" && scope !== "document") return;
  let run = runs.get(documentId);
  if (!run) runs.set(documentId, (run = {}));
  const seen = run[scope];
  run[scope] = seen
    ? [Math.min(seen[0], index), Math.max(seen[1], index + 1)]
    : [index, index + 1];
}

/**
 * Takes a delivery down. A head only moves over operations that follow on the
 * ones before: where some are missing it stays, and the catch-up fetches them.
 */
export async function advanceHead(
  db: Kysely<DB>,
  documentId: string,
  run: HeadRun,
): Promise<void> {
  const fromStart = (range?: [number, number]) =>
    range?.[0] === 0 ? range[1] : 0;
  await db
    .insertInto("graph_heads")
    .values({
      document_id: documentId,
      global_head: fromStart(run.global),
      document_head: fromStart(run.document),
      // Its first operation is among these: all of it came after this version.
      projection: run.document?.[0] === 0 ? PROJECTION_VERSION : null,
      state_at: run.stateAt ?? null,
    })
    .onConflict((oc) =>
      oc.column("document_id").doUpdateSet((eb) => {
        const moved = (
          column: "global_head" | "document_head",
          range?: [number, number],
        ) =>
          range
            ? eb
                .case()
                .when(
                  eb.and([
                    eb(`graph_heads.${column}`, ">=", range[0]),
                    eb(`graph_heads.${column}`, "<", range[1]),
                  ]),
                )
                .then(range[1])
                .else(eb.ref(`graph_heads.${column}`))
                .end()
            : eb.ref(`graph_heads.${column}`);
        return {
          global_head: moved("global_head", run.global),
          document_head: moved("document_head", run.document),
          state_at: run.stateAt ?? eb.ref("graph_heads.state_at"),
        };
      }),
    )
    .execute();
}

/** The document was read as it is now. */
export async function setHead(db: Kysely<DB>, head: GraphHead): Promise<void> {
  const { document_id: _, ...values } = head;
  await db
    .insertInto("graph_heads")
    .values(head)
    .onConflict((oc) => oc.column("document_id").doUpdateSet(values))
    .execute();
}

export async function headOf(
  db: Kysely<DB>,
  documentId: string,
): Promise<GraphHead | undefined> {
  return db
    .selectFrom("graph_heads")
    .selectAll()
    .where("document_id", "=", documentId)
    .executeTakeFirst();
}

/**
 * An index made before this table: earlier versions read the whole log in its
 * order, so the last operation in the history tells how far each document got.
 * `projection` stays empty, as such a run may have been broken off with old
 * states in the rows: the first start reads each document once.
 */
export async function seedHeads(db: Kysely<DB>): Promise<void> {
  const any = await db
    .selectFrom("graph_heads")
    .select("document_id")
    .limit(1)
    .executeTakeFirst();
  if (any) return;
  await db
    .insertInto("graph_heads")
    .columns(["document_id", "global_head", "document_head"])
    .expression((eb) =>
      eb
        .selectFrom("graph_operations")
        .select((o) => [
          "document_id",
          o.fn
            .coalesce(
              o.fn.max(
                o
                  .case()
                  .when("scope", "=", "global")
                  .then(o("index", "+", 1))
                  .end(),
              ),
              o.lit(0),
            )
            .as("global_head"),
          o.fn
            .coalesce(
              o.fn.max(
                o
                  .case()
                  .when("scope", "=", "document")
                  .then(o("index", "+", 1))
                  .end(),
              ),
              o.lit(0),
            )
            .as("document_head"),
        ])
        .groupBy("document_id"),
    )
    .onConflict((oc) => oc.column("document_id").doNothing())
    .execute();
}
