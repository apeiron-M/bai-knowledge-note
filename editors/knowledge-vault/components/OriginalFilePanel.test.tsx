import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { mountHook, update } from "../../shared/test/mount-hook.js";
import { useOriginalFile } from "./OriginalFilePanel.js";
import { PdfPages } from "./PdfPages.js";
import { TextOriginal } from "./TextOriginal.js";

it("releases late and displayed object URLs and reloads a failed original on retry", async () => {
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const load = vi.fn<(ref: string) => Promise<{ url: string; mimeType: string }>>();
  const view = await mountHook((ref: string | null) => useOriginalFile(ref, load), null);
  const old = Promise.withResolvers<{ url: string; mimeType: string }>();
  load.mockReturnValueOnce(old.promise).mockRejectedValueOnce(new Error("offline"));
  await view.render("old");
  expect(view.current().state.kind).toBe("loading");
  await view.render("new");
  await update(() => old.resolve({ url: "blob:old", mimeType: "image/png" }));
  expect(revoke).toHaveBeenCalledWith("blob:old");
  expect(view.current().state).toEqual({ kind: "failed", message: "We couldn't get the original. Please try again." });
  load.mockResolvedValueOnce({ url: "blob:new", mimeType: "image/png" });
  await update(view.current().retry);
  expect(view.current().state).toMatchObject({ kind: "ready", url: "blob:new" });
  await view.render(null);
  expect(revoke).toHaveBeenCalledWith("blob:new");
  revoke.mockRestore();
});

it("renders each original's pending state before effects run", () => {
  expect(renderToStaticMarkup(<PdfPages url="blob:pdf" name="Draft" />)).toContain("Drawing the pages");
  expect(renderToStaticMarkup(<TextOriginal url="blob:text" markdown={false} />)).toContain("Reading the file");
});
