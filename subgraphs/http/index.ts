import { registerHttpRoutes } from "./register.js";
import {
  Subgraph,
  type SchemaBuilder,
  type SubgraphSchemaEntry,
} from "@powerhousedao/reactor-api";
import { ph } from "document-model";
import { HttpQueries } from "./schema.js";

export class HttpSubgraph extends Subgraph {
  static override readonly subgraphName = "http";
  additionalContextFields = {};

  async onSetup(): Promise<void> {
    try {
      registerHttpRoutes(this.http, this);
    } catch (error) {
      // An UnroutableScope throws here; the GraphQL surface must survive it.
      console.warn(
        `[http] route registration skipped: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  async onDisconnect(): Promise<void> {}

  static override getSchema(
    schema: SchemaBuilder<HttpSubgraph>,
  ): readonly SubgraphSchemaEntry<HttpSubgraph>[] {
    return [
      schema.query("http", {
        type: ph.ref(HttpQueries, { required: true }),
        // A namespace field: it returns an object so its children resolve.
        resolve: () => ({}),
      }),
      schema.field(HttpQueries, "example", {
        args: { driveId: ph.String({ required: true }) },
        type: ph.String(),
        resolve: () => "example",
      }),
    ];
  }
}
