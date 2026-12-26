import {
  Subgraph,
  type SchemaBuilder,
  type SubgraphSchemaEntry,
} from "@powerhousedao/reactor-api";
import { offerAssistant } from "./assistant.js";
import { knowledgeGraphEntries } from "./entries.js";

/**
 * The vault's graph queries on the Switchboard, at /graphql/knowledge-graph.
 *
 * The schema is in entries.ts and the resolvers are in resolvers.ts, so the
 * in-page vault (browser/knowledge-graph.ts) serves the same subgraph without
 * this class, which needs the server's `Subgraph` base.
 */
export class KnowledgeGraphSubgraph extends Subgraph {
  static override readonly subgraphName = "knowledge-graph";
  additionalContextFields = {};
  async onSetup() {
    offerAssistant();
  }
  async onDisconnect() {}

  static override getSchema(
    schema: SchemaBuilder<KnowledgeGraphSubgraph>,
  ): readonly SubgraphSchemaEntry<KnowledgeGraphSubgraph>[] {
    return knowledgeGraphEntries(schema);
  }
}
