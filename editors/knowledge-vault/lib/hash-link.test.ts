import "../../shared/test/browser-globals.js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetLocation } from "../../shared/test/browser-globals.js";

vi.mock("@powerhousedao/reactor-browser", () => ({
  extractDriveSlugFromPath: (path: string) => /^\/d\/([^/]+)/.exec(path)?.[1],
  extractNodeSlugFromPath: (path: string) =>
    /^\/d\/[^/]+\/([^/]+)/.exec(path)?.[1],
  extractDriveIdFromSlug: (slug: string) => {
    const match = /-([0-9a-f-]{36})$/i.exec(slug);
    return match?.[1];
  },
}));

import {
  PENDING_HASH_TTL_MS,
  captureLocationHash,
  clearPendingHash,
  parseVaultHash,
  peekPendingHash,
  replaceLocationHash,
  stashPendingHash,
} from "./hash-link.js";

describe("parseVaultHash", () => {
  it("parses note, map of content, and source hash routes", () => {
    expect(parseVaultHash("#/note/note-123")).toEqual({
      type: "document",
      kind: "note",
      documentType: "bai/knowledge-note",
      label: "note",
      id: "note-123",
      heading: undefined,
    });
    expect(parseVaultHash("#/moc/moc-456")).toEqual({
      type: "document",
      kind: "moc",
      documentType: "bai/moc",
      label: "map of content",
      id: "moc-456",
      heading: undefined,
    });
    expect(parseVaultHash("#/source/src-789")).toEqual({
      type: "document",
      kind: "source",
      documentType: "bai/source",
      label: "source",
      id: "src-789",
      heading: undefined,
    });
  });

  it("extracts an optional heading from a document hash route", () => {
    expect(parseVaultHash("#/note/note-123#key-findings")).toEqual({
      type: "document",
      kind: "note",
      documentType: "bai/knowledge-note",
      label: "note",
      id: "note-123",
      heading: "key-findings",
    });
  });

  it("parses heading fragments and ignores empty or unknown slash routes", () => {
    expect(parseVaultHash("#Key%20Findings")).toEqual({
      type: "heading",
      heading: "Key Findings",
      raw: "#Key%20Findings",
    });
    expect(parseVaultHash("")).toBeNull();
    expect(parseVaultHash("#")).toBeNull();
    expect(parseVaultHash("#/unknown/123")).toBeNull();
  });
});

describe("pending hash storage", () => {
  beforeEach(() => {
    sessionStorage.clear();
    clearPendingHash();
    resetLocation("http://localhost:3000/");
  });

  it("captures and matches a hash across a canonical drive slug redirect", () => {
    const driveId = "c5893e1b-0000-4000-8000-000000000000";
    resetLocation(`http://localhost:3000/d/${driveId}#/note/n-1`);
    captureLocationHash();

    const found = peekPendingHash({ driveId, driveSlug: "knowledge-vault" });
    expect(found?.hash).toBe("#/note/n-1");
    expect(found?.driveRef).toBe(driveId);
  });

  it("captures a heading hash alongside the node slug on a document link", () => {
    resetLocation(
      "http://localhost:3000/d/knowledge-vault/my-note-n1#overview",
    );
    captureLocationHash("drive-1");

    const found = peekPendingHash({
      driveId: "drive-1",
      driveSlug: "knowledge-vault",
    });
    expect(found?.nodeSlug).toBe("my-note-n1");
    expect(found?.hash).toBe("#overview");
  });

  it("does not leak a pending hash to a different drive and expires after TTL", () => {
    stashPendingHash({ driveRef: "vault-a", hash: "#/note/n-1" }, 1_000);
    expect(
      peekPendingHash({ driveId: "other-id", driveSlug: "vault-b" }, 2_000),
    ).toBeNull();
    expect(
      peekPendingHash(
        { driveId: "a-id", driveSlug: "vault-a" },
        1_000 + PENDING_HASH_TTL_MS + 1,
      ),
    ).toBeNull();
  });

  it("replaces the URL hash in place without dropping history.state", () => {
    resetLocation("http://localhost:3000/d/knowledge-vault/my-note?tab=read");
    const spy = vi.spyOn(window.history, "replaceState");
    const onHash = vi.fn();
    window.addEventListener("hashchange", onHash);

    replaceLocationHash("#key-findings");

    expect(spy).toHaveBeenCalledWith(
      window.history.state,
      "",
      "/d/knowledge-vault/my-note?tab=read#key-findings",
    );
    expect(window.location.hash).toBe("#key-findings");
    expect(onHash).toHaveBeenCalledTimes(1);

    replaceLocationHash("");
    expect(window.location.hash).toBe("");
    window.removeEventListener("hashchange", onHash);
    spy.mockRestore();
  });
});
