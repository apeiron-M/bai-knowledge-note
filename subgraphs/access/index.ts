import {
  Subgraph,
  type SchemaBuilder,
  type SubgraphSchemaEntry,
} from "@powerhousedao/reactor-api";
import { ph } from "document-model";
import { accessMap, canManage } from "./resolvers.js";
import { AccessMap } from "./schema.js";

export class AccessSubgraph extends Subgraph {
  static override readonly subgraphName = "access";
  additionalContextFields = {};
  async onSetup() {}
  async onDisconnect() {}

  static override getSchema(
    schema: SchemaBuilder<AccessSubgraph>,
  ): readonly SubgraphSchemaEntry<AccessSubgraph>[] {
    return [
      schema.query("accessMap", {
        description:
          "Every grant, protection and operation restriction in a drive, in one call.\nRequires ADMIN of the drive: it publishes the whole access list.",
        args: { driveId: ph.ID({ required: true }) },
        type: ph.ref(AccessMap, { required: true }),
        resolve: ({ args, request, subgraph }) =>
          accessMap(subgraph, args, request),
      }),
      schema.query("canManage", {
        description:
          "Whether the caller administers this document — the host's own canManage\npredicate: supreme admin, owner, or an ADMIN grant. Anonymous callers get\nfalse.\n\nA boolean, so asking has no side effects. The host's documentAccess answers\nthe same question but by REFUSING, and it logs every refusal as an error —\nso probing it to decide whether to show an admin menu wrote an error line\ninto the Switchboard log for every non-admin session.",
        args: { documentId: ph.ID({ required: true }) },
        type: ph.Boolean({ required: true }),
        resolve: ({ args, request, subgraph }) =>
          canManage(subgraph, args, request),
      }),
    ];
  }
}
