import "../../shared/test/browser-globals.js";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { addPastedSource, PasteTextDialog } from "./PasteTextDialog.js";

vi.mock("@powerhousedao/reactor-browser", () => ({
  setSelectedNode: vi.fn(),
  useSelectedDriveId: () => "drive-1",
  useSelectedDrive: () => [undefined],
}));

describe("PasteTextDialog", () => {
  it("opens on the text, with nothing created until Add", () => {
    const html = renderToStaticMarkup(<PasteTextDialog open onClose={() => {}} />);
    expect(html).toContain("<textarea");
    expect(html).toContain('aria-label="Title"');
    expect(html).toMatch(/<button type="submit" disabled=""[^>]*>Add source<\/button>/);
  });

  it("renders nothing while closed", () => {
    expect(renderToStaticMarkup(<PasteTextDialog open={false} onClose={() => {}} />)).toBe("");
  });

  it("creates the source with its content and queues it, in one request", async () => {
    const post = vi.fn().mockResolvedValue({ id: "src-1" });
    const id = await addPastedSource({ post } as never, { driveId: "drive-1", title: "Notes", text: "Body\n\nMore" });
    expect(id).toBe("src-1");
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith("/sources", {
      drive: "drive-1",
      title: "Notes",
      content: "Body\n\nMore",
      sourceType: "MANUAL_ENTRY",
      queue: true,
    });
  });
});
