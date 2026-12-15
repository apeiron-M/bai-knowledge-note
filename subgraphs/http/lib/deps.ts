import type { IReactorClient } from "@powerhousedao/reactor";
import type {
  BaseSubgraph,
  IAuthorizationService,
} from "@powerhousedao/reactor-api";
import type { createGraphQuery } from "../../../processors/graph-indexer/query.js";

export type GraphQuery = ReturnType<typeof createGraphQuery>;

export interface HttpRouteDeps {
  /**
   * The reads and the job calls the routes use, and the write half for creating
   * and deleting documents. The client's own `create`, `createDocumentInDrive`
   * and `deleteDocuments` are deprecated since Powerhouse 6.3: a write goes
   * through `write`, and its handle says when the result can be read.
   */
  reactorClient: Pick<
    IReactorClient,
    | "get"
    | "getOperations"
    | "executeAsync"
    | "waitForJob"
    | "find"
    | "getDocumentModelModule"
  > & {
    write: Pick<IReactorClient["write"], "create" | "deleteDocuments"> & {
      drives: Pick<IReactorClient["write"]["drives"], "addFile">;
    };
  };
  resolveCanonicalDocumentId: BaseSubgraph["resolveCanonicalDocumentId"];
  authorization: Pick<
    IAuthorizationService,
    "canRead" | "canWrite" | "canMutate" | "isSupremeAdmin"
  >;
  now(): Date;
  /** A new id. Action ids come from here, so they must increase in the order they are made (see `stampActions`). */
  uuid(): string;
}
