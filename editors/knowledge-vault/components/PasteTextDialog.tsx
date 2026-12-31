import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDialogFocus } from "../../shared/use-dialog-focus.js";
import { vaultError } from "../../shared/vault-error.js";
import {
  setSelectedNode,
  useSelectedDrive,
  useSelectedDriveId,
} from "@powerhousedao/reactor-browser";
import { pinnedVaultApi } from "../lib/intake-store.js";
import type { VaultApi } from "../lib/vault-api.js";
import { announceDocumentMutation } from "../lib/remote-reactor.js";
import { triggerVaultPull } from "../hooks/use-remote-first.js";

type PasteTextDialogProps = {
  open: boolean;
  onClose: () => void;
};

/** How long the new source may take to reach the page's drive before it is opened anyway. */
const APPEAR_WITHIN_MS = 8_000;

/** Creates the pasted source with its content, queued; resolves with its id. */
export async function addPastedSource(
  api: Pick<VaultApi, "post">,
  options: { driveId: string; title: string; text: string },
): Promise<string> {
  const { id } = await api.post<{ id: string }>("/sources", {
    drive: options.driveId,
    title: options.title,
    content: options.text,
    sourceType: "MANUAL_ENTRY",
    queue: true,
  });
  return id;
}

/**
 * Paste text as a source: the text first, then one `POST sources` that creates
 * the source with its content and queues it. Nothing exists until Add is
 * pressed, so a cancelled paste leaves no empty source behind — and the source
 * opens once the page's drive has it, which on the desktop (no sync; the drive
 * follows the engine's events) is a moment after the engine answers.
 */
export function PasteTextDialog({ open, onClose }: PasteTextDialogProps) {
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const driveId = useSelectedDriveId();
  const [drive] = useSelectedDrive();
  const nodeIds = useRef<Set<string>>(new Set());
  useLayoutEffect(() => {
    nodeIds.current = new Set(
      ((drive?.state as { global?: { nodes?: { id: string }[] } } | undefined)?.global?.nodes ?? []).map((n) => n.id),
    );
  });

  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setTitle("");
      setText("");
      setBusy(false);
      setError(null);
    }
  }

  useDialogFocus(open, textRef);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  if (!open) return null;

  const effectiveTitle = title.trim();
  const ready = Boolean(driveId && text.trim() && effectiveTitle && !busy);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || !driveId) return;
    setBusy(true);
    setError(null);
    try {
      const id = await addPastedSource(pinnedVaultApi(), { driveId, title: effectiveTitle, text });
      announceDocumentMutation(driveId);
      triggerVaultPull();
      const until = Date.now() + APPEAR_WITHIN_MS;
      while (!nodeIds.current.has(id) && Date.now() < until) {
        await new Promise((r) => setTimeout(r, 200));
      }
      onClose();
      setSelectedNode(id);
    } catch (err) {
      setError(vaultError(err, "add your text"));
      setBusy(false);
    }
  }

  const field = {
    backgroundColor: "var(--bai-bg)",
    border: "1px solid var(--bai-border)",
    color: "var(--bai-text-secondary)",
  };

  return (
    <div data-own-touch className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={busy ? undefined : onClose} />
      <form
        onSubmit={handleSubmit}
        aria-label="Paste text as a source"
        className="relative z-10 flex max-h-[85vh] w-[min(640px,92vw)] flex-col rounded-2xl p-6 shadow-2xl"
        style={{ backgroundColor: "var(--bai-surface)", border: "1px solid var(--bai-border)" }}
      >
        <h2 className="text-lg font-bold" style={{ color: "var(--bai-text)" }}>
          Paste text
        </h2>
        <p className="mt-1 text-xs" style={{ color: "var(--bai-text-muted)" }}>
          It becomes a source in /sources/ and is queued for processing.
        </p>
        <textarea
          ref={textRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste or type the text here…"
          aria-label="Text"
          className="mt-5 min-h-[240px] flex-1 resize-y rounded-xl px-4 py-3 font-mono text-sm outline-none"
          style={field}
        />
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title"
          aria-label="Title"
          className="mt-3 w-full rounded-xl px-4 py-3 text-sm outline-none"
          style={field}
        />
        {error && (
          <p role="alert" className="mt-3 text-xs" style={{ color: "var(--bai-danger, #f87171)" }}>
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl px-5 py-2.5 text-sm font-medium transition-colors hover:bg-white/5 disabled:opacity-40"
            style={{ color: "var(--bai-text-tertiary)" }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!ready}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors hover:opacity-80 disabled:opacity-40"
            style={{ backgroundColor: "var(--bai-accent)", color: "var(--bai-accent-text)" }}
          >
            {busy ? "Adding…" : "Add source"}
          </button>
        </div>
      </form>
    </div>
  );
}
