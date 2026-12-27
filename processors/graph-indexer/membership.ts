/**
 * Which documents belong to THIS processor's drive.
 *
 * The processor manager has no drive dimension: `ProcessorFilter` matches on
 * document type / scope / branch / id, and `OperationContext` carries no
 * driveId, so every instance of this processor is fed every drive's
 * operations. Without a membership gate each namespace ends up holding a
 * copy of every other vault on the server — measured locally as thirteen
 * namespaces (one per drive, twelve of them e2e leftovers) each indexing and
 * embedding the same 594 documents.
 *
 * On the server the reactor's containment edges decide (see `containment.ts`
 * for why not the drive's `nodes` list): one indexed lookup for each document
 * the instance hears of, remembered, and none for a document whose edge
 * `ADD_RELATIONSHIP (drive → document, "child")` was itself delivered — it
 * arrives in the document's own creation job, before its first state. When
 * the lookup fails, the document counts as somebody else's and `onUnknown`
 * is told, so that the catch-up looks at it again.
 *
 * A host whose client has no relationship index (Connect's own reactor) reads
 * with its user's rights. There the drive document's `state.global.nodes`
 * decides, loaded once and again (throttled) whenever it looks stale, plus
 * `ADD_FILE` / `COPY_NODE` / `DELETE_NODE` on the drive document. Until the
 * drive has been read the gate is OPEN: a vault that loses its index because
 * its own drive could not be read for a moment is worse than a few foreign
 * rows.
 */

import {
  CONTAINMENT_RELATIONSHIP_TYPE,
  containersOf,
  relationshipIndexOf,
  type RelationshipIndex,
} from "./containment.js";

/** The subset of the reactor client the gate needs — kept narrow for tests. */
export type DriveReader = {
  get(identifier: string): Promise<unknown>;
};

export type DriveMembershipDeps = {
  driveId: string;
  /** Absent (unit tests, hosts without a client) → membership is unknown
   * and the gate stays open. */
  client?: DriveReader;
  /** The relationship index, when the host offers it apart from the client. */
  index?: Pick<RelationshipIndex, "getIncoming">;
  /** Told when the index could not say whose a document is. */
  onUnknown?: (documentId: string, error: unknown) => void;
  /** Injectable clock (ms since epoch). */
  now?: () => number;
};

/** Minimum gap between two reads of the drive document. */
export const MEMBERSHIP_REFRESH_THROTTLE_MS = 5_000;

/** How many documents known to be another drive's are remembered; past it the memory starts again. */
export const MAX_REMEMBERED_FOREIGN = 50_000;

type DriveNode = { id: string };

type MembershipSignal = {
  documentId: string;
  actionType: string;
  input: unknown;
};

export class DriveMembership {
  private ids: Set<string> | null = null;
  private lastReadMs = -Infinity;
  private inflight: Promise<void> | null = null;
  private warned = false;
  private readonly index: Pick<RelationshipIndex, "getIncoming"> | null;
  /** Documents the relationship index placed in this drive. */
  private readonly held = new Set<string>();
  /** Documents the relationship index placed in another drive. */
  private readonly foreign = new Set<string>();

  constructor(private readonly deps: DriveMembershipDeps) {
    this.index = deps.index ?? relationshipIndexOf(deps.client);
  }

  get driveId(): string {
    return this.deps.driveId;
  }

  /** `true` once the drive document has been read at least once. */
  get known(): boolean {
    return this.ids !== null;
  }

  /** Snapshot of the loaded set (tests, diagnostics). */
  get size(): number {
    return this.ids?.size ?? 0;
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now();
  }

  /**
   * Learn membership from an operation BEFORE deciding whether to index it.
   * Call this for every operation in a batch first, then `has()` — the
   * containment edge and the document's initial state travel together.
   */
  observe({ documentId, actionType, input }: MembershipSignal): void {
    const i = (input ?? {}) as {
      id?: string;
      targetId?: string;
      sourceId?: string;
      relationshipType?: string;
    };
    if (
      actionType === "ADD_RELATIONSHIP" &&
      i.sourceId === this.deps.driveId &&
      i.relationshipType === CONTAINMENT_RELATIONSHIP_TYPE &&
      i.targetId
    ) {
      this.add(i.targetId);
      return;
    }
    if (
      actionType === "REMOVE_RELATIONSHIP" &&
      i.sourceId === this.deps.driveId &&
      i.relationshipType === CONTAINMENT_RELATIONSHIP_TYPE &&
      i.targetId
    ) {
      this.drop(i.targetId);
      return;
    }
    if (documentId !== this.deps.driveId) return;
    switch (actionType) {
      case "ADD_FILE":
      case "ADD_FOLDER":
        if (i.id && !this.index) this.add(i.id);
        return;
      case "COPY_NODE":
        if (i.targetId && !this.index) this.add(i.targetId);
        return;
      case "DELETE_NODE":
        if (i.id) this.drop(i.id);
        return;
      default:
        return;
    }
  }

  /** Is `documentId` one of ours? */
  async has(documentId: string): Promise<boolean> {
    if (documentId === this.deps.driveId) return true;
    if (this.index) return this.isHeld(documentId, this.index);
    if (this.ids === null) await this.load();
    if (this.ids === null) return true;
    if (this.ids.has(documentId)) return true;
    if (this.now() - this.lastReadMs >= MEMBERSHIP_REFRESH_THROTTLE_MS) {
      await this.load();
      if (this.ids.has(documentId)) return true;
    }
    return false;
  }

  /** Every drive's operations reach every instance, so the answer is remembered either way. */
  private async isHeld(documentId: string, index: Pick<RelationshipIndex, "getIncoming">): Promise<boolean> {
    if (this.held.has(documentId)) return true;
    if (this.foreign.has(documentId)) return false;
    let containers: string[];
    try {
      containers = await containersOf(index, documentId);
    } catch (error) {
      this.deps.onUnknown?.(documentId, error);
      return false;
    }
    if (containers.includes(this.deps.driveId)) {
      this.add(documentId);
      return true;
    }
    // Held by nobody, as yet: that may change without an operation of ours.
    if (containers.length > 0) {
      if (this.foreign.size >= MAX_REMEMBERED_FOREIGN) this.foreign.clear();
      this.foreign.add(documentId);
    }
    return false;
  }

  private add(id: string): void {
    // Learned signals are only trustworthy relative to a loaded set; with no
    // set we are open anyway, and a partial set built from live signals would
    // silently exclude every pre-existing document.
    this.ids?.add(id);
    if (this.index) this.held.add(id);
    this.foreign.delete(id);
  }

  private drop(id: string): void {
    this.ids?.delete(id);
    this.held.delete(id);
  }

  /** Read the drive document; on failure keep whatever we had. */
  private async load(): Promise<void> {
    if (!this.deps.client) return;
    if (this.inflight) return this.inflight;
    this.inflight = (async () => {
      this.lastReadMs = this.now();
      try {
        const drive = (await this.deps.client!.get(this.deps.driveId)) as {
          state?: { global?: { nodes?: DriveNode[] } };
        };
        const nodes = drive.state?.global?.nodes;
        if (!Array.isArray(nodes)) throw new Error("drive has no node list");
        const next = new Set<string>(nodes.map((n) => n.id));
        // Keep ids learned from live signals that the snapshot may not have
        // caught up with yet (the containment edge precedes ADD_FILE).
        if (this.ids) for (const id of this.ids) next.add(id);
        this.ids = next;
      } catch (error) {
        if (!this.warned) {
          this.warned = true;
          console.warn(
            `[GraphIndexer] Could not read drive ${this.deps.driveId} for membership — indexing everything until it can be read:`,
            error instanceof Error ? error.message : error,
          );
        }
      } finally {
        this.inflight = null;
      }
    })();
    return this.inflight;
  }
}
