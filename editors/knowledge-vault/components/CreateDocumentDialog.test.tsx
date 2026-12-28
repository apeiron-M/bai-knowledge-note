import "../../shared/test/browser-globals.js";
import { beforeEach, expect, it, vi } from "vitest";
import { createNamedDocument } from "./CreateDocumentDialog.js";

const mocks = vi.hoisted(() => ({ create: vi.fn(), apply: vi.fn() }));
vi.mock("@powerhousedao/reactor-browser", () => ({
  setSelectedNode: vi.fn(),
  useSelectedDriveId: () => "drive-1",
}));
vi.mock("../hooks/use-drive-init.js", () => ({
  useFolderMap: () => new Map(),
}));
vi.mock("../hooks/use-remote-first.js", () => ({ triggerVaultPull: vi.fn() }));
vi.mock("../hooks/use-save-answer.js", () => ({ applyAndWait: mocks.apply }));
vi.mock("../lib/remote-reactor.js", () => ({
  createDocumentRemote: mocks.create,
}));

const options = {
  name: "A sealed switch lasts five years",
  driveId: "drive-1",
};

beforeEach(() => {
  mocks.create.mockReset().mockResolvedValue("new-1");
  mocks.apply.mockReset().mockResolvedValue([]);
});

it("makes the typed name the title of a new note", async () => {
  expect(
    await createNamedDocument({
      ...options,
      documentType: "bai/knowledge-note",
    }),
  ).toBe("new-1");
  expect(mocks.apply).toHaveBeenCalledWith(
    [
      expect.objectContaining({
        type: "SET_TITLE",
        input: expect.objectContaining({ title: options.name }),
      }),
    ],
    "new-1",
  );
});

it("still opens the note when its title could not be saved", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.apply.mockResolvedValue(["No answer."]);
  expect(
    await createNamedDocument({
      ...options,
      documentType: "bai/knowledge-note",
    }),
  ).toBe("new-1");
  log.mockRestore();
});

it("leaves the title of a map to its own form", async () => {
  await createNamedDocument({ ...options, documentType: "bai/moc" });
  expect(mocks.apply).not.toHaveBeenCalled();
});
