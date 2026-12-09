/**
 * The knowledge-graph subgraph, executed in the page: the same schema entries
 * and the same resolvers the Switchboard serves, over the in-page engine's
 * relational database and reactor client. Only the subgraph class stays
 * server-side.
 */
import type { BaseSubgraph } from "@powerhousedao/reactor-api";
import { buildASTSchema, type ExecutionResult } from "graphql";
import { knowledgeGraphDocument } from "../subgraphs/knowledge-graph/entries.js";
import { getResolvers } from "../subgraphs/knowledge-graph/resolvers.js";
import { reindexDrive } from "../subgraphs/knowledge-graph/helpers/reindex.js";
import { attachResolvers, execute, type GraphQLBody } from "./graphql-runtime.js";

export type KnowledgeGraphService = {
  execute(body: GraphQLBody): Promise<ExecutionResult>;
  /** Rebuild the drive's index from its documents and relationships. */
  reindex(driveId: string): Promise<{ indexedNodes: number; indexedEdges: number; errors: string[] }>;
};

export function createKnowledgeGraphService(subgraph: BaseSubgraph): KnowledgeGraphService {
  // The types come from the subgraph's entries; the resolvers are attached from
  // the map, as they always were in the page.
  const schema = attachResolvers(buildASTSchema(knowledgeGraphDocument()), getResolvers(subgraph));
  return {
    execute: (body) => execute(schema, body, {}),
    reindex: (driveId) => reindexDrive(subgraph as never, driveId),
  };
}
