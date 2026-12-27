import { describe, expect, it, vi } from "vitest";
import type { HttpRouteDeps } from "./deps.js";
import { findDocumentInDrive } from "./drive-tree.js";

const QUEUE = "bai/pipeline-queue";

/** A drive that lists two queues, of which it holds only the second. */
function deps(places: Record<string, string>) {
  const nodes = Object.keys(places).map((id) => ({ id, documentType: QUEUE }));
  return {
    reactorClient: {
      get: vi.fn(() =>
        Promise.resolve({
          header: { id: "vault" },
          state: { global: { nodes } },
        }),
      ),
      read: {
        documentIndexer: {
          getIncoming: (id: string) =>
            Promise.resolve({
              results: [
                {
                  sourceId: places[id],
                  targetId: id,
                  relationshipType: "child",
                },
              ],
            }),
        },
      },
    },
  } as unknown as HttpRouteDeps;
}

describe("the document of a type in a drive", () => {
  it("is one the drive holds, not one of another drive that somebody listed there", async () => {
    expect(
      await findDocumentInDrive(
        deps({ theirs: "other-vault", ours: "vault" }),
        "my-vault",
        QUEUE,
      ),
    ).toBe("ours");
    expect(
      await findDocumentInDrive(
        deps({ theirs: "other-vault" }),
        "my-vault",
        QUEUE,
      ),
    ).toBeUndefined();
  });
});
