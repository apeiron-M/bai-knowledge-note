import { useState } from "react";
import { setSelectedNode } from "@powerhousedao/reactor-browser";
import { prefetchOnHover } from "../../lib/prefetch.js";
import type { TrailEntry } from "../../hooks/use-chat.js";

// Same buckets SearchView uses, so a hit looks the same in chat as in search.
function similarityColor(score: number): string {
  if (score >= 0.7) return "#10b981";
  if (score >= 0.45) return "#f59e0b";
  return "#6b7280";
}

interface Hit {
  documentId: string;
  title?: string | null;
  similarity?: number;
  noteType?: string | null;
  linkType?: string | null;
}

/** Pull the openable rows out of whatever shape a tool returned. */
function hitsOf(entry: TrailEntry): Hit[] {
  const d = entry.data;
  if (Array.isArray(d)) {
    return d.filter(
      (x): x is Hit =>
        !!x &&
        typeof x === "object" &&
        typeof (x as Hit).documentId === "string",
    );
  }
  if (d && typeof d === "object") {
    const obj = d as {
      outgoing?: Hit[];
      incoming?: Hit[];
      hits?: Hit[];
      related?: Hit[];
      documentId?: string;
      title?: string;
      items?: { id: string; name: string | null }[];
    };
    if (obj.outgoing || obj.incoming)
      return [...(obj.outgoing ?? []), ...(obj.incoming ?? [])];
    // search_vault returns its hits beside the neighbourhood it found; both
    // are openable, and the related notes are often what the reader wants next.
    if (obj.hits || obj.related)
      return [...(obj.hits ?? []), ...(obj.related ?? [])];
    if (typeof obj.documentId === "string") return [obj as Hit];
    if (Array.isArray(obj.items))
      return obj.items.map((i) => ({ documentId: i.id, title: i.name }));
  }
  return [];
}

/**
 * The reading trail: one row per tool call, expandable to what it found.
 * This is the one deliberately prominent element in the chat — the vault is
 * a graph, and watching the model walk it is the point.
 */
export function ChatToolTrail({
  trail,
  live,
}: {
  trail: TrailEntry[];
  live: boolean;
}) {
  if (trail.length === 0) return null;
  return (
    <ol className="my-2 space-y-0.5" aria-label="Reading trail">
      {trail.map((entry, i) => (
        <TrailRow
          key={i}
          entry={entry}
          pulse={live && i === trail.length - 1}
        />
      ))}
    </ol>
  );
}

function TrailRow({ entry, pulse }: { entry: TrailEntry; pulse: boolean }) {
  const [open, setOpen] = useState(false);
  const hits = entry.ok ? hitsOf(entry) : [];
  const expandable = hits.length > 0;

  return (
    <li>
      <button
        type="button"
        onClick={() => expandable && setOpen((v) => !v)}
        disabled={!expandable}
        className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left font-mono text-[11px] leading-4 transition-colors enabled:hover:bg-[var(--bai-hover)] disabled:cursor-default"
        style={{ color: entry.ok ? "var(--bai-text-muted)" : "#ef4444" }}
      >
        <svg
          className={`h-3 w-3 shrink-0 transition-transform ${open ? "rotate-90" : ""} ${pulse ? "animate-pulse" : ""}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          style={{ opacity: expandable ? 1 : 0.35 }}
        >
          <path d="M9 18l6-6-6-6" />
        </svg>
        <span className="truncate">{readableStep(entry)}</span>
        {expandable && (
          <span className="ml-auto shrink-0">{hits.length}</span>
        )}
      </button>

      {open && (
        <ul
          className="mb-1 ml-5 space-y-px border-l pl-3"
          style={{ borderColor: "var(--bai-border)" }}
        >
          {hits.slice(0, 20).map((h) => (
            <li key={h.documentId}>
              <button
                type="button"
                onClick={() => setSelectedNode(h.documentId)}
                {...prefetchOnHover(h.documentId)}
                className="group flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-xs transition-colors hover:bg-[var(--bai-hover)]"
                style={{ color: "var(--bai-text-secondary)" }}
              >
                {typeof h.similarity === "number" && (
                  <span
                    className="shrink-0 rounded px-1 font-mono text-[10px] font-semibold"
                    style={{
                      color: similarityColor(h.similarity),
                      backgroundColor: `${similarityColor(h.similarity)}15`,
                    }}
                  >
                    {Math.round(h.similarity * 100)}%
                  </span>
                )}
                {h.linkType && (
                  <span
                    className="shrink-0 rounded px-1 font-mono text-[9px]"
                    style={{
                      backgroundColor: "var(--bai-hover)",
                      color: "var(--bai-text-muted)",
                    }}
                  >
                    {h.linkType}
                  </span>
                )}
                <span className="truncate group-hover:text-[var(--bai-accent)]">
                  {h.title ?? h.documentId}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

const KIND_WORDS: [RegExp, string][] = [
  [/\bbai\/knowledge-note\b/g, "note"],
  [/\bbai\/source\b/g, "source"],
  [/\bbai\/moc\b/g, "topic"],
  [/\bbai\/tension\b/g, "contradiction"],
  [/\bbai\/observation\b/g, "observation"],
  [/\bbai\/wbs\b/g, "work breakdown"],
  [/\bpowerhouse\/scopeofwork\b/g, "scope of work"],
];

/** What each tool does, for the step that says it failed. */
const TOOL_WORDS: Record<string, string> = {
  search_vault: "search the vault",
  keyword_search: "search for the words",
  notes_by_status: "list the notes",
  list_contradictions: "list the contradictions",
  topic_maps: "read the topics",
  read_note: "read a note",
  read_notes: "read the notes",
  list_topics: "list the topics",
  notes_by_topic: "list the notes on a topic",
  related_notes: "find related notes",
  linked_notes: "find linked notes",
  recent_changes: "read the latest changes",
  what_changed: "read what changed",
  document_history: "read a document's history",
  vault_editors: "read who works here",
  vault_stats: "count what is in the vault",
  list_documents: "list the documents",
  list_sources: "list the sources",
  list_projects: "list the projects",
  read_document: "read a document",
  search_web: "search the web",
  ens_lookup: "look up a name",
  read_url: "read a web page",
  work_operations: "look up what can be changed",
  propose_work_changes: "prepare the changes",
};

/**
 * A step as the trail shows it. A failed one says what we couldn't do: why is
 * for the AI, which gets the error itself, and for the console.
 */
export function readableStep({ tool, ok, summary }: Pick<TrailEntry, "tool" | "ok" | "summary">): string {
  if (ok || tool === "compat" || tool === "router") return readableTrail(summary);
  return `couldn't ${TOOL_WORDS[tool] ?? "finish this step"}`;
}

/** A trail step in the reader's words: `read bai/source "…"` → `read source "…"`. */
export function readableTrail(summary: string): string {
  return KIND_WORDS.reduce((text, [pattern, word]) => text.replace(pattern, word), summary);
}
