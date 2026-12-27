// `IProcessorHostModule` moved out of `@powerhousedao/shared/processors`
// in 6.2.2-dev.71 (only `IProcessorHostModuleBase` remains there); the
// codegen-emitted factory builders now source these types from
// reactor-browser, so this hand-written factory follows the same
// convention. Type-only: erased at compile time, safe in the
// switchboard (node) bundle.
import type {
  IProcessorHostModule,
  ProcessorFilter,
  ProcessorRecord,
} from "@powerhousedao/reactor-browser";
import type { PHDocumentHeader } from "document-model";
import type { IReactorReadClient } from "@powerhousedao/reactor";
import type { IProcessorDispatch } from "@powerhousedao/shared/processors";
import { DocumentSource } from "./catch-up.js";
import { relationshipIndexOf, type RelationshipIndex } from "./containment.js";
import { GraphIndexerProcessor } from "./index.js";
import { INDEXED_DOCUMENT_TYPES } from "./project.js";
import { SOURCE_DOCUMENT_TYPE } from "./source-timeline.js";

/** The drive-app whose drives this processor indexes and embeds. */
const KNOWLEDGE_VAULT_APP = "knowledge-vault";

/** The document that marks a drive as a knowledge vault even when its header
 * predates `preferredEditor` — the same test the agent plugin uses. */
const VAULT_MARKER_DOCUMENT_TYPE = "bai/vault-config";

/** Vetra's own development drives (document models, previews) never hold
 * knowledge notes and are recognizable by id in every code path. */
const isVetraSystemDrive = (driveId: string) =>
  driveId.startsWith("vetra-") || driveId.startsWith("preview-");

type DriveVerdict =
  | { index: true; reason: string }
  | { index: false; reason: string };

/**
 * Decide whether a drive is a knowledge vault. Pure over the two facts that
 * identify one — the drive-app in its header and the presence of a
 * `bai/vault-config` node — so the factory and its tests share one rule.
 *
 *   - preferredEditor === "knowledge-vault" → index
 *   - any other preferredEditor → skip (it belongs to another app)
 *   - no preferredEditor: index only if the drive holds a vault-config;
 *     `nodes === null` means we could not read the drive → fail OPEN.
 */
export function judgeDrive(
  driveId: string,
  preferredEditor: string | null | undefined,
  nodes: ReadonlyArray<{ documentType?: string | null }> | null,
): DriveVerdict {
  if (isVetraSystemDrive(driveId)) {
    return { index: false, reason: "Vetra system drive" };
  }
  if (preferredEditor === KNOWLEDGE_VAULT_APP) {
    return { index: true, reason: `app: ${KNOWLEDGE_VAULT_APP}` };
  }
  if (preferredEditor) {
    return { index: false, reason: `app: ${preferredEditor}` };
  }
  if (nodes === null) {
    return {
      index: true,
      reason: "drive unreadable at registration — failing open",
    };
  }
  if (nodes.some((n) => n.documentType === VAULT_MARKER_DOCUMENT_TYPE)) {
    return { index: true, reason: `holds a ${VAULT_MARKER_DOCUMENT_TYPE}` };
  }
  return {
    index: false,
    reason: `no preferredEditor and no ${VAULT_MARKER_DOCUMENT_TYPE}`,
  };
}

/**
 * The header the manager hands a factory is only real for drives created
 * while the server runs. Drives that already existed at registration arrive
 * as reactor's `createMinimalDriveHeader` — no meta, no slug — so resolve
 * the truth through the client when the header is silent.
 */
async function resolveDrive(
  client: Pick<IReactorReadClient, "get"> | undefined,
  driveHeader: PHDocumentHeader,
): Promise<{
  preferredEditor: string | null | undefined;
  nodes: Array<{ documentType?: string | null }> | null;
}> {
  const fromHeader = driveHeader.meta?.preferredEditor;
  if (fromHeader || !client) {
    return { preferredEditor: fromHeader, nodes: null };
  }
  try {
    const drive = (await client.get(driveHeader.id)) as {
      header?: { meta?: { preferredEditor?: string | null } };
      state?: {
        global?: { nodes?: Array<{ documentType?: string | null }> };
      };
    };
    return {
      preferredEditor: drive.header?.meta?.preferredEditor,
      nodes: drive.state?.global?.nodes ?? null,
    };
  } catch (error) {
    console.warn(
      `[GraphIndexer] Could not read drive ${driveHeader.id} at registration:`,
      error instanceof Error ? error.message : error,
    );
    return { preferredEditor: undefined, nodes: null };
  }
}

/** The relationship index the host offers to processors, or the one behind its client. */
function relationshipIndex(module: IProcessorHostModule, client: unknown): RelationshipIndex | null {
  try {
    const index = (module as Partial<IProcessorHostModule>).getReadModel?.<RelationshipIndex>("document-indexer");
    if (index && typeof index.getOutgoing === "function") return index;
  } catch {
    // Not offered under this name: the client's own is the same.
  }
  const index = relationshipIndexOf(client);
  return index && typeof index.getOutgoing === "function" ? index : null;
}

export const graphIndexerFactoryBuilder = (module: IProcessorHostModule) => {
  return async (driveHeader: PHDocumentHeader): Promise<ProcessorRecord[]> => {
    // Scope: only knowledge-vault drives get a graph index + embeddings.
    // The processor manager broadcasts every filter-matching operation to
    // every instance regardless of drive (ProcessorFilter has no drive
    // dimension and OperationContext carries no driveId), so this gate is
    // the first of two: every instance we don't create is one namespace
    // that doesn't duplicate the vault's notes and one boot backfill that
    // doesn't re-embed them. The second gate — per-operation drive
    // membership inside the processor — keeps the instances we do create
    // from indexing each other's drives.
    //
    // The host module's read client and its dispatch (its `client`, the
    // facade over both, is deprecated since Powerhouse 6.3). Typed on the
    // host module; taken structurally anyway, so an older host degrades: one
    // with only the facade still reads through it, and one with neither is
    // identified by its header alone.
    const host = module as {
      read?: IReactorReadClient;
      client?: IReactorReadClient;
      dispatch?: IProcessorDispatch;
    };
    const client = host.read ?? host.client;
    const dispatch = host.dispatch;
    const { preferredEditor, nodes } = await resolveDrive(client, driveHeader);
    const verdict = judgeDrive(driveHeader.id, preferredEditor, nodes);
    if (!verdict.index) {
      console.log(
        `[GraphIndexer] Skipping drive ${driveHeader.id} (${verdict.reason})`,
      );
      return [];
    }

    const namespace = GraphIndexerProcessor.getNamespace(driveHeader.id);
    console.log(
      `[GraphIndexer] Factory called for drive: ${driveHeader.id}, namespace: ${namespace}`,
    );

    const store =
      await module.relationalDb.createNamespace<GraphIndexerProcessor>(
        namespace,
      );

    // `scope: ["global", "document"]` — the indexer needs to see
    // ADD_RELATIONSHIP / REMOVE_RELATIONSHIP, which are reactor-native
    // system actions dispatched in `document` scope. Without that scope in
    // the filter, our indexer is blind to every edge change and
    // graph_edges never updates.
    //
    // `documentType` is every kind the projection indexes (see project.ts),
    // sources — kept only as small rows for the source timeline, never as
    // nodes, and only on the server: nothing in the browser reads them, and
    // each would cost a parse of the source's full text — and the drive
    // document itself, whose DELETE_NODE is how a deleted document leaves
    // the projection.
    const serverSide = module.processorApp !== "connect" && typeof window === "undefined";
    const filter: ProcessorFilter = {
      branch: ["main"],
      documentId: ["*"],
      documentType: [...INDEXED_DOCUMENT_TYPES, ...(serverSide ? [SOURCE_DOCUMENT_TYPE] : []), "powerhouse/document-drive"],
      scope: ["global", "document"],
    };

    // Derived-document automation runs on the Switchboard host only. The
    // browser instance indexes for its own reads but must never write, or
    // both hosts would open a tension for the same contradiction.
    const automate =
      module.processorApp !== "connect" &&
      typeof window === "undefined" &&
      client !== undefined &&
      dispatch !== undefined;

    // Which documents a drive holds, and what they say, straight from the
    // reactor: with both, the index finds by itself what it has not seen.
    const index = serverSide ? relationshipIndex(module, client) : null;
    const source = client && index && typeof client.getMany === "function" ? new DocumentSource(client, index) : undefined;

    const processor = new GraphIndexerProcessor(namespace, filter, store, driveHeader.id, {
      automation: automate ? { driveId: driveHeader.id, read: client, dispatch } : undefined,
      // Second gate (see above). Without a client the processor cannot
      // learn who its members are and stays open, exactly as before.
      membership: client ? { driveId: driveHeader.id, client, index: index ?? undefined } : undefined,
      source,
    });
    await processor.initAndUpgrade();
    // Here and not earlier: by now the host has fixed where the deliveries of
    // a new version begin, so nothing falls between the two. In the
    // background: a delivery meanwhile is taken in beside it.
    void processor.recovery?.run().catch(() => undefined);

    console.log(
      `[GraphIndexer] Processor created for drive: ${driveHeader.id} (${verdict.reason}` +
        (processor.membershipGated ? ", drive-scoped" : ", unscoped") +
        (processor.automationEnabled
          ? ", automation: CONTRADICTS → tension)"
          : ", read-only)"),
    );

    return [
      {
        processor,
        filter,
        // Every version of the package is a new processor to the host. From the
        // beginning, each read the log of the whole Switchboard and went back
        // through every old state of every note, embedding their texts again.
        startFrom: source ? ("current" as const) : ("beginning" as const),
        // After a restart the host lets these few go before the replays of
        // other packages; the states are read from the documents.
        ...(source ? { replayState: "operations" as const } : {}),
      },
    ];
  };
};
