import { useState, useEffect, useRef } from "react";
import { useDialogFocus } from "../../shared/use-dialog-focus.js";
import {
  setSelectedNode,
  useSelectedDriveId,
} from "@powerhousedao/reactor-browser";
import { useFolderMap } from "../hooks/use-drive-init.js";
import { createDocumentRemote } from "../lib/remote-reactor.js";
import { applyAndWait } from "../hooks/use-save-answer.js";
import { toEnvelopes } from "../../shared/action-envelope.js";
import { triggerVaultPull } from "../hooks/use-remote-first.js";

type CreateDocumentDialogProps = {
  open: boolean;
  documentType: string;
  documentTypeLabel: string;
  onClose: () => void;
};

/**
 * Maps document types to their target folder paths.
 * Documents are placed in structured folders, not drive root.
 */
const DOC_TYPE_FOLDER: Record<string, string> = {
  "bai/knowledge-note": "knowledge/notes",
  "bai/moc": "knowledge",
  "bai/source": "sources",
  "bai/observation": "ops",
  "bai/tension": "ops",
  "bai/health-report": "ops/health",
  "bai/research-claim": "research",
  "bai/wbs": "projects",
};

/**
 * Creates the document under the typed name. A note's title is its claim, and
 * the typed name is one, so it becomes the title too. A map and a source ask for
 * their title in a form of their own, which starts with this name.
 */
export async function createNamedDocument(
  options: Parameters<typeof createDocumentRemote>[0],
): Promise<string> {
  const id = await createDocumentRemote(options);
  if (options.documentType === "bai/knowledge-note") {
    const input = { title: options.name, updatedAt: new Date().toISOString() };
    const failed = await applyAndWait(
      toEnvelopes([{ type: "SET_TITLE", input }]),
      id,
    );
    // The note is there and opens; its title can be typed again.
    if (failed.length > 0)
      console.error("[CreateDocument] Title not saved:", failed[0]);
  }
  return id;
}

export function CreateDocumentDialog({
  open,
  documentType,
  documentTypeLabel,
  onClose,
}: CreateDocumentDialogProps) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const driveId = useSelectedDriveId();
  const folderMap = useFolderMap();

  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setName("");
      setLoading(false);
    }
  }

  useDialogFocus(open, inputRef);

  useEffect(() => {
    if (!open) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !driveId || loading) return;
    setLoading(true);
    try {
      const targetFolder = DOC_TYPE_FOLDER[documentType];
      const parentFolderId = targetFolder
        ? folderMap.get(targetFolder)
        : undefined;
      // Create on the Switchboard: the vault is server-authoritative, and
      // a locally-created document could never persist (the drive's
      // replica exceeds Chrome's IndexedDB value limit) nor sync (the
      // channel is scoped to the drive document).
      const newId = await createNamedDocument({
        documentType,
        name: name.trim(),
        driveId,
        parentFolderId,
        targetFolderPath: targetFolder,
      });
      // The local tree learns about the new node via the (scoped) sync
      // channel; nudge it so the node appears immediately.
      triggerVaultPull();
      onClose();
      setSelectedNode(newId);
    } catch (err) {
      console.error("[CreateDocument] Failed:", err);
      setLoading(false);
    }
  }

  if (!open) return null;

  const targetFolder = DOC_TYPE_FOLDER[documentType];

  return (
    <div data-own-touch className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <form
        onSubmit={handleSubmit}
        className="relative z-10 w-[420px] rounded-2xl p-6 shadow-2xl"
        style={{
          backgroundColor: "var(--bai-surface)",
          border: "1px solid var(--bai-border)",
        }}
      >
        <h2 className="text-lg font-bold" style={{ color: "var(--bai-text)" }}>
          Create {documentTypeLabel}
        </h2>
        <p className="mt-1 text-xs" style={{ color: "var(--bai-text-muted)" }}>
          {documentType}
          {targetFolder && (
            <span className="ml-2" style={{ color: "var(--bai-text-faint)" }}>
              &rarr; /{targetFolder}/
            </span>
          )}
        </p>

        <div className="mt-5">
          <input
            ref={inputRef}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`Name your ${documentTypeLabel.toLowerCase()}...`}
            className="w-full rounded-xl px-4 py-3 text-sm outline-none"
            style={{
              backgroundColor: "var(--bai-bg)",
              border: "1px solid var(--bai-border)",
              color: "var(--bai-text-secondary)",
            }}
          />
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-5 py-2.5 text-sm font-medium transition-colors hover:bg-white/5"
            style={{ color: "var(--bai-text-tertiary)" }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name.trim() || loading}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors hover:opacity-80 disabled:opacity-40"
            style={{
              backgroundColor: "var(--bai-accent)",
              color: "var(--bai-accent-text)",
            }}
          >
            {loading ? "Creating..." : "Create"}
          </button>
        </div>
      </form>
    </div>
  );
}
