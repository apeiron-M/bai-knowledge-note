import type { BaseSubgraph } from "@powerhousedao/reactor-api";
import { generateActionId } from "document-model";
import {
  getEmbedding,
  searchSimilar,
} from "../../processors/graph-indexer/embedding-store.js";
import { isCurrentNode } from "../../processors/graph-indexer/query.js";
import { readAccessMap } from "../access/access-map.js";
import { getDb, getQuery } from "../knowledge-graph/helpers/db.js";
import { reindexDrive } from "../knowledge-graph/helpers/reindex.js";
import { backfillDriveSourceHistory } from "../knowledge-graph/helpers/source-history.js";
import type { HttpRouteDeps } from "./lib/deps.js";
import type { StructureRouteDeps } from "./routes/structure.js";

export function buildHttpRouteDeps(subgraph: BaseSubgraph): HttpRouteDeps {
  return {
    reactorClient: subgraph.reactorClient,
    resolveCanonicalDocumentId: (identifier, ctx) =>
      subgraph.resolveCanonicalDocumentId(identifier, ctx),
    authorization: subgraph.authorizationService,
    now: () => new Date(),
    uuid: () => generateActionId(),   // UUIDv7, increasing within this process
  };
}

export function buildStructureRouteDeps(
  subgraph: BaseSubgraph,
): StructureRouteDeps {
  return {
    ...buildHttpRouteDeps(subgraph),
    getQuery: (driveId: string) => getQuery(subgraph, driveId),
    similar: async (driveId: string, documentId: string, limit: number) => {
      const db = getDb(subgraph, driveId);
      const embedding = await getEmbedding(db, documentId);
      if (!embedding) return [];
      const results = await searchSimilar(db, embedding, limit * 2 + 1);
      const query = getQuery(subgraph, driveId);
      const candidates = results.filter((r) => r.documentId !== documentId);
      const nodes = await query.nodesByDocumentIds(
        candidates.map((r) => r.documentId),
      );
      const out: { node: unknown; similarity: number }[] = [];
      for (const result of candidates) {
        const node = nodes.get(result.documentId);
        if (node && isCurrentNode(node)) {
          out.push({ node, similarity: result.similarity });
          if (out.length >= limit) break;
        }
      }
      return out;
    },
    reindex: (driveId: string) => reindexDrive(subgraph, driveId),
    accessMap: (driveId: string) => readAccessMap(subgraph, driveId),
    backfillSourceHistory: (driveId: string, opts: { all: boolean }) =>
      backfillDriveSourceHistory(subgraph, driveId, opts),
    authorization: subgraph.authorizationService,
  };
}