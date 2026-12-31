import type { DocumentDispatch } from "@powerhousedao/reactor-browser";
import type {
  ScopeOfWorkAction,
  ScopeOfWorkDocument,
} from "document-models/scope-of-work";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  EditorContext,
  makeDispatch,
  type ConfirmOptions,
  type EditorContextValue,
} from "../lib/context.js";
import { SOW_CSS } from "../lib/styles.js";
import { RevisionHistory, ToolbarCloseButton } from "@powerhousedao/design-system/connect";
import { useDocumentOperations } from "@powerhousedao/reactor-browser";
import { notify } from "../../shared/notify.js";
import type { View } from "../lib/model.js";
import { DeliverableInspector } from "../inspector/DeliverableInspector.js";
import { DeliverablesView } from "../views/DeliverablesView.js";
import { MilestoneView } from "../views/MilestoneView.js";
import { OverviewView } from "../views/OverviewView.js";
import { ProjectView } from "../views/ProjectView.js";
import { ProjectsView } from "../views/ProjectsView.js";
import { RoadmapView } from "../views/RoadmapView.js";
import { RoadmapsView } from "../views/RoadmapsView.js";
import { TeamView } from "../views/TeamView.js";
import { WbsView } from "../views/WbsView.js";
import { useSowIntent } from "../../shared/sow-intent.js";
import { locate } from "../lib/model.js";
import {
  onPhone,
  readInspectorLayout,
  writeInspectorLayout,
  readRailOpen,
  writeRailOpen,
  type InspectorLayout,
} from "../lib/prefs.js";
import { OutlineRail } from "./OutlineRail.js";
import { ConfirmDialog, Toast } from "./ui.js";
import { vaultError } from "../../shared/vault-error.js";

const FONTS_ID = "sow-editor-fonts";
const FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=JetBrains+Mono:wght@400;500&display=swap";

/** The scope history opens on: global when it has operations, else the first scope that has. */
function openingScope(
  scopes: readonly string[],
  // A scope the document has never written to has no entry.
  revision: Readonly<Partial<Record<string, number>>>,
): string {
  if ((revision.global ?? 0) > 0) return "global";
  return scopes.find((scope) => (revision[scope] ?? 0) > 0) ?? scopes[0] ?? "global";
}

/**
 * The document's operations in the component Connect shows for history: one
 * scope at a time, a page at a time. Mounted only while history is open, so
 * nothing is fetched before that.
 */
function DocumentHistory({
  document,
  onClose,
}: {
  document: ScopeOfWorkDocument;
  onClose: () => void;
}) {
  const revision = document.header.revision;
  const scopes = useMemo(() => {
    const keys = Object.keys(revision);
    return keys.length > 0 ? keys : ["global"];
  }, [revision]);
  const [scope, setScope] = useState(() => openingScope(scopes, revision));
  const selected = scopes.includes(scope) ? scope : openingScope(scopes, revision);
  const { operations, isLoading, hasNextPage, fetchNextPage, error } =
    useDocumentOperations(document.header.id, selected, { limit: 500 });
  // The history shows the error's own words: give it ours
  const shownError = useMemo(
    () => error && new Error(vaultError(error, "load all changes")),
    [error],
  );
  return (
    <RevisionHistory
      documentTitle={document.header.name}
      documentId={document.header.id}
      operations={operations}
      isLoading={isLoading}
      hasNextPage={hasNextPage}
      onLoadNextPage={fetchNextPage}
      error={shownError}
      scopes={scopes}
      scope={selected}
      onScopeChange={setScope}
      documentState={document.state}
      onClose={onClose}
      onCopyState={() => notify("success", "Copied document state to clipboard")}
      onCopyDocId={() => notify("success", "Copied document ID to clipboard")}
    />
  );
}

export function Shell({
  document,
  dispatch: rawDispatch,
  toolbar,
  toolbarOpen = true,
  historyOpen = false,
  onCloseHistory,
}: {
  document: ScopeOfWorkDocument;
  dispatch: DocumentDispatch<ScopeOfWorkAction>;
  /** The document toolbar; laid out in the grid row above the canvas. */
  toolbar?: ReactNode;
  /**
   * Whether the toolbar drawer is open. While it is hidden, its close button is
   * hidden with it, so the Shell shows one in the canvas corner instead.
   */
  toolbarOpen?: boolean;
  /** Show the document's revision history in the canvas, rail intact. */
  historyOpen?: boolean;
  onCloseHistory?: () => void;
}) {
  const state = document.state.global;
  // The vault can ask for a specific project/section — or, from a chat
  // citation, for any item by id — when it opens this document (see
  // shared/sow-intent.ts). Read during render so the first paint is already
  // the requested view — a useEffect would flash the overview first — and
  // released only when the document is left, so a first render that suspends
  // and is retried, or an editor Connect remounts for the same document (it
  // re-keys on the package version, which resolves late on a cold start),
  // still finds it. Losing it in either case is what made the deep link land
  // on the overview the first time and work the second.
  const intent = useSowIntent(document.header.id);
  const [initial] = useState<{
    view: View;
    selected: string | null;
    /** A `locate` the state could not answer yet; retried as state arrives. */
    pendingLocate: string | null;
  }>(() => {
    const overview = { view: { kind: "overview" } as View, selected: null, pendingLocate: null };
    if (!intent) return overview;
    if (intent.kind === "locate") {
      const found = locate(state, intent.id);
      return found
        ? { ...found, pendingLocate: null }
        : { ...overview, pendingLocate: intent.id };
    }
    if (intent.kind === "goal") return overview; // goals live in the WBS editor
    return { view: intent, selected: null, pendingLocate: null };
  });
  const [view, setView] = useState<View>(initial.view);
  const [selected, setSelected] = useState<string | null>(initial.selected);
  // An id the document did not hold at mount — a citation of an item that a
  // revalidation is about to deliver — is resolved the moment it appears,
  // then forgotten. `state` is replaced wholesale per revision, so this runs
  // exactly when there is something new to look at.
  const [pendingLocate, setPendingLocate] = useState(initial.pendingLocate);
  const found = useMemo(() => pendingLocate && locate(state, pendingLocate), [state, pendingLocate]);
  if (found) {
    setPendingLocate(null);
    setView(found.view);
    setSelected(found.selected);
  } else if (selected && !state.deliverables.some((d) => d.id === selected)) {
    setSelected(null);
  }
  const [inspectorLayout, setInspectorLayout] =
    useState<InspectorLayout>(readInspectorLayout);
  const [railOpen, setRailOpen] = useState(readRailOpen);
  const [error, setError] = useState<string | null>(null);
  // A high-water mark, not rendered — so a ref, not state. As state it was
  // a dependency of the effect that also set it, which meant the effect
  // re-ran to observe its own write.
  const seenOpsRef = useRef(globalOperations(document).length);

  const selectionClick = useRef(false);
  // a click that changes the selection or the mode must not be mistaken for a click outside
  const consumeClick = useCallback(() => {
    selectionClick.current = true;
    setTimeout(() => {
      selectionClick.current = false;
    }, 0);
  }, []);
  const close = useCallback(() => {
    setSelected(null);
  }, []);
  const select = useCallback(
    (id: string | null) => {
      consumeClick();
      if (id === null) close();
      else setSelected(id);
    },
    [consumeClick, close],
  );

  // fill the viewport from wherever the host places us down to the bottom edge — no fixed chrome guess
  const rootRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const fit = () => {
      const top = Math.max(0, Math.round(el.getBoundingClientRect().top));
      // As high as one can see, and clear of a phone's own bar below.
      el.style.height = `calc(100dvh - ${top}px - env(safe-area-inset-bottom, 0px))`;
    };
    fit();
    globalThis.addEventListener("resize", fit);
    const observer = new ResizeObserver(fit);
    observer.observe(globalThis.document.body);
    return () => {
      globalThis.removeEventListener("resize", fit);
      observer.disconnect();
    };
  }, []);

  // display faces: injected once, shared by every open editor instance
  useEffect(() => {
    if (globalThis.document.getElementById(FONTS_ID)) return;
    const link = globalThis.document.createElement("link");
    link.id = FONTS_ID;
    link.rel = "stylesheet";
    link.href = FONTS_HREF;
    globalThis.document.head.appendChild(link);
  }, []);

  // reducer rejections are recorded on the operation, not thrown: surface the newest one.
  // Connect may hand the editor a document without an operations log, so read it defensively.
  // Memoized on the document: `globalOperations` returns a fresh array every
  // call, so as a bare render-body value it made this effect re-run after
  // every single render of the Shell.
  const ops = useMemo(() => globalOperations(document), [document]);
  useEffect(() => {
    const seen = seenOpsRef.current;
    seenOpsRef.current = ops.length;
    if (ops.length <= seen) return;
    const failed = ops
      .slice(seen)
      .find((op) => op.error !== undefined && op.error !== "");
    if (failed?.error) setError(vaultError(failed.error, "save your change"));
  }, [ops]);

  // the inspector behaves like a drawer: a click anywhere outside it closes it.
  // We listen on `click`, not `pointerdown`, so the layout does not shift between press
  // and release; selecting controls (rows, cards, "+ Add") mark their click as consumed
  // so they switch the inspected deliverable instead of closing.
  const inspectorRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!selected) return;
    const onClick = (e: MouseEvent) => {
      if (selectionClick.current) return;
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (!globalThis.document.contains(target)) return; // re-rendered away mid-click: not an outside click
      if (inspectorRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest(".sow-modal")) return;
      if (target instanceof Element && target.closest(".sow-confirm")) return;
      if (target instanceof Element && target.closest(".sow .toast")) return;
      close();
    };
    globalThis.document.addEventListener("click", onClick);
    return () => globalThis.document.removeEventListener("click", onClick);
  }, [selected, close]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    globalThis.addEventListener("keydown", onKey);
    return () => globalThis.removeEventListener("keydown", onKey);
  }, [close]);

  const dispatch = useMemo(
    () => makeDispatch(rawDispatch, setError),
    [rawDispatch],
  );
  const go = useCallback((v: View) => {
    setView(v);
    if (onPhone()) setRailOpen(false);
  }, []);
  const today = useMemo(() => new Date(), []);
  const toggleInspectorLayout = useCallback(() => {
    consumeClick();
    setInspectorLayout((v) => (v === "modal" ? "sidebar" : "modal"));
  }, [consumeClick]);
  useEffect(() => {
    writeInspectorLayout(inspectorLayout);
  }, [inspectorLayout]);
  const toggleRail = useCallback(() => {
    consumeClick();
    setRailOpen((v) => !v);
  }, [consumeClick]);
  useEffect(() => {
    writeRailOpen(railOpen);
  }, [railOpen]);
  // Tell the vault shell (when hosted) whether the rail is open. The shell
  // sizes its tab-bar column from --sow-rail-w, which this editor's
  // stylesheet defines on the host — by breakpoint, and as 0 while
  // data-sow-rail="closed". Nothing measures anything.
  useEffect(() => {
    const host = rootRef.current?.closest<HTMLElement>(
      "[data-vault-hosts-editor]",
    );
    if (!host) return;
    host.setAttribute("data-sow-rail", railOpen ? "open" : "closed");
    return () => host.removeAttribute("data-sow-rail");
  }, [railOpen]);

  const pendingConfirm = useRef<{
    resolve: (ok: boolean) => void;
  } | null>(null);
  const [confirmOpts, setConfirmOpts] = useState<ConfirmOptions | null>(null);
  const settleConfirm = useCallback((ok: boolean) => {
    pendingConfirm.current?.resolve(ok);
    pendingConfirm.current = null;
    setConfirmOpts(null);
  }, []);
  const confirm = useCallback((opts: ConfirmOptions) => {
    pendingConfirm.current?.resolve(false);
    return new Promise<boolean>((resolve) => {
      pendingConfirm.current = { resolve };
      setConfirmOpts(opts);
    });
  }, []);
  const ctx: EditorContextValue = useMemo(
    () => ({
      documentId: document.header.id,
      state,
      dispatch,
      view,
      go,
      selected,
      select,
      today,
      inspectorLayout,
      toggleInspectorLayout,
      confirm,
    }),
    [
      document.header.id,
      state,
      dispatch,
      view,
      go,
      selected,
      select,
      today,
      inspectorLayout,
      toggleInspectorLayout,
      confirm,
    ],
  );

  // Beside the page there is no room for it on a phone.
  const beside = inspectorLayout === "sidebar" && !onPhone();
  const showSidebar = selected !== null && beside;
  const showModal = selected !== null && !beside;

  const canvas = (() => {
    switch (view.kind) {
      case "roadmaps":
        return <RoadmapsView />;
      case "projects":
        return <ProjectsView />;
      case "roadmap":
        return <RoadmapView id={view.id} />;
      case "milestone":
        return <MilestoneView id={view.id} />;
      case "project":
        return <ProjectView id={view.id} />;
      case "deliverables":
        return (
          <DeliverablesView
            key={JSON.stringify(view.filters ?? {})}
            initial={view.filters}
          />
        );
      case "wbs":
        return <WbsView projectId={view.projectId} />;
      case "team":
        return <TeamView />;
      default:
        return <OverviewView />;
    }
  })();

  return (
    <EditorContext.Provider value={ctx}>
      <style aria-hidden="true">{SOW_CSS}</style>
      <div
        ref={rootRef}
        className={`sow ${showSidebar ? "" : "no-inspector"}${railOpen ? "" : " no-rail"}`}
      >
        {toolbar}
        {!historyOpen && (
          // Same close as the toolbar, in the canvas corner while the drawer
          // is folded. Isolated inside `.sow` so Connect/vault settings paint
          // above it; faded rather than unmounted so it can animate with the
          // drawer. `inert` takes it out of the tab order while hidden.
          <div
            className={`sow-close sow-embed${toolbarOpen ? " is-hidden" : ""}`}
            aria-hidden={toolbarOpen}
            inert={toolbarOpen}
          >
            <ToolbarCloseButton document={document} />
          </div>
        )}
        <OutlineRail railOpen={railOpen} onToggle={toggleRail} />
        {historyOpen ? (
          // The same component Connect shows for history — but here, in the
          // canvas, so the rail stays as the user left it. `sow-embed` keeps
          // the editor's button/input resets off its controls.
          <main className="canvas sow-embed" key="history">
            <DocumentHistory
              document={document}
              onClose={() => onCloseHistory?.()}
            />
          </main>
        ) : (
          <main
            className="canvas"
            key={`${view.kind}:${"id" in view ? view.id : ""}`}
          >
            {canvas}
          </main>
        )}
        <aside ref={inspectorRef} className="inspector" aria-label="Inspector">
          {showSidebar && selected && <DeliverableInspector id={selected} />}
        </aside>
        {showModal && selected && (
          <div
            className="sow-scrim"
            role="presentation"
            onClick={() => select(null)}
          >
            <div
              className="sow-modal"
              role="dialog"
              aria-modal="true"
              aria-label="Deliverable"
              onClick={(e) => e.stopPropagation()}
            >
              <DeliverableInspector id={selected} />
            </div>
          </div>
        )}
        {confirmOpts && (
          <ConfirmDialog
            title={confirmOpts.title}
            body={confirmOpts.body}
            confirmLabel={confirmOpts.confirmLabel}
            onCancel={() => settleConfirm(false)}
            onConfirm={() => settleConfirm(true)}
          />
        )}
        {error && (
          <Toast message={error} error onClose={() => setError(null)} />
        )}
      </div>
    </EditorContext.Provider>
  );
}

type LoggedOperation = { error?: string };
/** The document's global operation log, or [] when the host did not include one. */
function globalOperations(doc: ScopeOfWorkDocument): LoggedOperation[] {
  const raw: unknown = (doc as { operations?: { global?: unknown } }).operations
    ?.global;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((op: unknown): LoggedOperation[] => {
    if (typeof op !== "object" || op === null) return [];
    const e: unknown = (op as { error?: unknown }).error;
    return [{ error: typeof e === "string" ? e : undefined }];
  });
}
