import { afterEach, describe, expect, it, vi } from "vitest";
import { isAnotherApps, isVaultDriveRef, vaultOnScreen } from "./vault-place.js";

const drive = (id: string, slug: string, app: string, ...nodes: string[]) => ({
  header: { id, slug, meta: { preferredEditor: app } },
  state: { global: { nodes: nodes.map((node) => ({ id: node })) } },
});
const drives = [
  drive("vault-1", "team-vault", "knowledge-vault", "note-1"),
  drive("sales-1", "sales", "power-bd", "lead-1"),
];

function show(selectedDriveId: string | undefined, pathname?: string) {
  vi.stubGlobal("window", { ph: { drives, selectedDriveId }, location: pathname && { pathname } });
}

afterEach(() => void vi.unstubAllGlobals());

describe("whose document it is", () => {
  it("goes by the drive that lists it, whichever drive is on screen", () => {
    for (const open of ["vault-1", "sales-1", undefined]) {
      show(open);
      expect(isAnotherApps("note-1")).toBe(false);
      expect(isAnotherApps("lead-1")).toBe(true);
      expect(isAnotherApps("team-vault")).toBe(false);
      expect(isAnotherApps("sales-1")).toBe(true);
    }
  });

  it("takes a document no drive lists for the vault's only while a vault is on screen", () => {
    show("vault-1");
    expect(isAnotherApps("made-a-moment-ago")).toBe(false);
    show("sales-1");
    expect(isAnotherApps("a-private-draft")).toBe(true);
    show(undefined);
    expect(isAnotherApps("a-private-draft")).toBe(true);
  });

  it("follows the address before Connect has selected the drive a link leads to", () => {
    show("sales-1", "/d/team-vault/note-1");
    expect(vaultOnScreen()).toBe(true);
    show("vault-1", "/d/sales");
    expect(vaultOnScreen()).toBe(false);
    show("vault-1", "/");
    expect(vaultOnScreen()).toBe(true);
  });

  it("knows a vault by id and by slug", () => {
    show("sales-1");
    expect(["vault-1", "team-vault", "sales", "note-1", undefined].map(isVaultDriveRef)).toEqual([true, true, false, false, false]);
  });

  it("claims nothing on a server", () => {
    expect(vaultOnScreen()).toBe(false);
    expect(isAnotherApps("anything")).toBe(true);
  });
});
