import "../../shared/test/browser-globals.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetLocation } from "../../shared/test/browser-globals.js";
import { mountHook } from "../../shared/test/mount-hook.js";

const setSelectedNodeMock = vi.hoisted(() => vi.fn());
const notifyMock = vi.hoisted(() => vi.fn());

vi.mock("@powerhousedao/reactor-browser", () => ({
  setSelectedNode: setSelectedNodeMock,
  extractDriveSlugFromPath: (path: string) => /^\/d\/([^/]+)/.exec(path)?.[1],
  extractNodeSlugFromPath: (path: string) =>
    /^\/d\/[^/]+\/([^/]+)/.exec(path)?.[1],
  extractDriveIdFromSlug: () => undefined,
}));

vi.mock("../../shared/notify.js", () => ({
  notify: notifyMock,
}));

import {
  clearPendingHash,
  peekPendingHash,
  stashPendingHash,
} from "../lib/hash-link.js";
import {
  useHashLink,
  type DocumentReadVerdict,
  type HashLinkNode,
} from "./use-hash-link.js";

const DRIVE_ID = "drive-kv-1";
const DRIVE_SLUG = "knowledge-vault";

const FILES: HashLinkNode[] = [
  { id: "note-1", documentType: "bai/knowledge-note" },
  { id: "moc-1", documentType: "bai/moc" },
  { id: "src-1", documentType: "bai/source" },
];

const alwaysAllowed = vi.fn(
  async (): Promise<DocumentReadVerdict> => "allowed",
);

describe("useHashLink", () => {
  beforeEach(() => {
    sessionStorage.clear();
    clearPendingHash();
    setSelectedNodeMock.mockReset();
    notifyMock.mockReset();
    alwaysAllowed.mockClear();
  });

  afterEach(() => {
    clearPendingHash();
  });

  it("opens a note, map of content, and source from #/<kind>/<id> using replace so Back works", async () => {
    for (const [hash, expectedId] of [
      ["#/note/note-1", "note-1"],
      ["#/moc/moc-1", "moc-1"],
      ["#/source/src-1", "src-1"],
    ] as const) {
      setSelectedNodeMock.mockReset();
      resetLocation(`http://localhost:3000/d/${DRIVE_SLUG}${hash}`);
      await mountHook(useHashLink, {
        driveId: DRIVE_ID,
        driveSlug: DRIVE_SLUG,
        fileNodes: FILES,
        selectedNodeId: undefined,
        treeLoaded: true,
        checkReadable: alwaysAllowed,
      });
      expect(setSelectedNodeMock).toHaveBeenCalledWith(expectedId, {
        replace: true,
      });
    }
  });

  it("waits while the vault tree is still loading, then opens once the node arrives", async () => {
    // Simulates boot.ts / sign-in having stashed the hash before Connect dropped it.
    resetLocation(`http://localhost:3000/d/${DRIVE_SLUG}`);
    stashPendingHash({ driveRef: DRIVE_SLUG, hash: "#/note/note-1" });

    const mounted = await mountHook(useHashLink, {
      driveId: DRIVE_ID,
      driveSlug: DRIVE_SLUG,
      fileNodes: [],
      selectedNodeId: undefined,
      treeLoaded: false,
      checkReadable: alwaysAllowed,
    });
    expect(setSelectedNodeMock).not.toHaveBeenCalled();
    expect(notifyMock).not.toHaveBeenCalled();
    // Stash stays intact until the tree actually loads.
    expect(
      peekPendingHash({ driveId: DRIVE_ID, driveSlug: DRIVE_SLUG }),
    ).not.toBeNull();

    await mounted.render({
      driveId: DRIVE_ID,
      driveSlug: DRIVE_SLUG,
      fileNodes: FILES,
      selectedNodeId: undefined,
      treeLoaded: true,
      checkReadable: alwaysAllowed,
    });
    expect(setSelectedNodeMock).toHaveBeenCalledWith("note-1", {
      replace: true,
    });
    // Consumed so pressing Back to /d/knowledge-vault does not re-open note-1.
    expect(
      peekPendingHash({ driveId: DRIVE_ID, driveSlug: DRIVE_SLUG }),
    ).toBeNull();
  });

  it("preserves a heading across #/note/<id>#<heading> once the note opens", async () => {
    resetLocation(
      `http://localhost:3000/d/${DRIVE_SLUG}#/note/note-1#key-findings`,
    );
    const mounted = await mountHook(useHashLink, {
      driveId: DRIVE_ID,
      driveSlug: DRIVE_SLUG,
      fileNodes: FILES,
      selectedNodeId: undefined,
      treeLoaded: true,
      checkReadable: alwaysAllowed,
    });
    expect(setSelectedNodeMock).toHaveBeenCalledWith("note-1", {
      replace: true,
    });

    // Connect navigates to the canonical node URL without the hash.
    resetLocation(`http://localhost:3000/d/${DRIVE_SLUG}/my-note-note-1`);
    await mounted.render({
      driveId: DRIVE_ID,
      driveSlug: DRIVE_SLUG,
      fileNodes: FILES,
      selectedNodeId: "note-1",
      treeLoaded: true,
      checkReadable: alwaysAllowed,
    });
    expect(window.location.hash).toBe("#key-findings");
    expect(
      peekPendingHash({ driveId: DRIVE_ID, driveSlug: DRIVE_SLUG }),
    ).toBeNull();
  });

  it("restores a heading fragment dropped during sign-in or drive reload on a document URL", async () => {
    resetLocation(`http://localhost:3000/d/${DRIVE_SLUG}/my-note-note-1`);
    stashPendingHash({
      driveRef: DRIVE_SLUG,
      nodeSlug: "my-note-note-1",
      hash: "#summary",
    });

    await mountHook(useHashLink, {
      driveId: DRIVE_ID,
      driveSlug: DRIVE_SLUG,
      fileNodes: FILES,
      selectedNodeId: "note-1",
      treeLoaded: true,
      checkReadable: alwaysAllowed,
    });

    expect(window.location.hash).toBe("#summary");
    expect(notifyMock).not.toHaveBeenCalled();
  });

  it("keeps the vault open and notifies when the target no longer exists", async () => {
    resetLocation(`http://localhost:3000/d/${DRIVE_SLUG}#/note/missing-id`);
    await mountHook(useHashLink, {
      driveId: DRIVE_ID,
      driveSlug: DRIVE_SLUG,
      fileNodes: FILES,
      selectedNodeId: undefined,
      treeLoaded: true,
      checkReadable: alwaysAllowed,
    });

    expect(setSelectedNodeMock).not.toHaveBeenCalled();
    expect(window.location.hash).toBe("");
    expect(notifyMock).toHaveBeenCalledWith(
      "warning",
      "Could not open that note",
      expect.stringContaining("deleted"),
    );
  });

  it("keeps the vault open and notifies when the reader may not see the target", async () => {
    resetLocation(`http://localhost:3000/d/${DRIVE_SLUG}#/source/src-1`);
    const forbidden = vi.fn(
      async (): Promise<DocumentReadVerdict> => "forbidden",
    );
    await mountHook(useHashLink, {
      driveId: DRIVE_ID,
      driveSlug: DRIVE_SLUG,
      fileNodes: FILES,
      selectedNodeId: undefined,
      treeLoaded: true,
      checkReadable: forbidden,
    });

    expect(setSelectedNodeMock).not.toHaveBeenCalled();
    expect(window.location.hash).toBe("");
    expect(notifyMock).toHaveBeenCalledWith(
      "warning",
      "You do not have permission to view that source",
      expect.any(String),
    );
  });

  it("notifies when Connect redirected a missing nodeSlug link back to the vault root", async () => {
    resetLocation(`http://localhost:3000/d/${DRIVE_SLUG}`);
    stashPendingHash({
      driveRef: DRIVE_SLUG,
      nodeSlug: "deleted-note-999",
      hash: "#section",
    });

    await mountHook(useHashLink, {
      driveId: DRIVE_ID,
      driveSlug: DRIVE_SLUG,
      fileNodes: FILES,
      selectedNodeId: undefined,
      treeLoaded: true,
      checkReadable: alwaysAllowed,
    });

    expect(notifyMock).toHaveBeenCalledWith(
      "warning",
      "Could not open that link",
      expect.stringContaining("deleted"),
    );
    expect(
      peekPendingHash({ driveId: DRIVE_ID, driveSlug: DRIVE_SLUG }),
    ).toBeNull();
  });
});
