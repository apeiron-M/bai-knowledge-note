import { registerHttpRoutes } from "./register.js";
import {
  Subgraph,
  type SchemaBuilder,
  type SubgraphSchemaEntry,
} from "@powerhousedao/reactor-api";
import type { ScopedRouteHandle } from "@powerhousedao/shared/processors";
import { ph } from "document-model";
import { HttpQueries } from "./schema.js";
import { startWorkflowUpdates } from "./workflow-updates.js";

export class HttpSubgraph extends Subgraph {
  static override readonly subgraphName = "http";
  additionalContextFields = {};
  /** The routes this instance registered: disposed when the Switchboard replaces it. */
  private routes: ScopedRouteHandle[] = [];

  async onSetup(): Promise<void> {
    try {
      this.routes = registerHttpRoutes(this.http, this);
    } catch (error) {
      // An UnroutableScope throws here; the GraphQL surface must survive it.
      console.warn(
        `[http] route registration skipped: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    // Not awaited: it waits for the Switchboard to answer.
    void startWorkflowUpdates();
  }

  onDisconnect(): Promise<void> {
    for (const route of this.routes.splice(0)) route.dispose();
    return Promise.resolve();
  }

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
