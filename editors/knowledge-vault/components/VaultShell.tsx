import { VAULT_CONTROLS_CSS } from "./vault-controls-css.js";
import { role } from "../lib/theme.js";
import { usePhone, usePhoneSidebar } from "../lib/phone/phone-sidebar.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";

/**
 * The vault's frame: a sidebar column and a content column, and nothing above
 * them. Everything that used to sit in a bar over the content — the vault's
 * name, the views, New, settings, the guide — lives in the sidebar, so the
 * content starts at the top of the window (design: docs/design/vault-view).
 *
 * On a phone (`usePhone`: the window) and in a frame narrower than
 * DRAWER_BELOW there is no sidebar column: the content takes the whole width,
 * a small floating button at the top left or a swipe to the right opens the
 * sidebar as a drawer, and anything picked in it closes it again. Views keep
 * their top row clear of the button with `--vault-menu-gap`, which is 0
 * everywhere else. On a phone the drawer also is the only way to Connect's
 * other apps, whose bar comes and goes with it (lib/phone/phone-sidebar.ts).
 */
export type VaultShellProps = {
  /** The content column. Owns its own scrolling. */
  children: ReactNode;
  /** The sidebar column. Omit when `sidebarHidden`. */
  sidebar?: ReactNode;
  /**
   * Published by the sidebar, which owns its width: a dragged width, or the
   * rail's. `undefined` leaves the column to CSS (256px; 220px in a frame
   * narrower than 1180px — style.css).
   */
  sidebarWidth?: number;
  /**
   * A hosted editor brings its own rail (the scope of work): the vault's
   * sidebar closes and the editor takes the whole frame. Its stylesheet keys on
   * `data-vault-hosts-editor` (editors/scope-of-work/lib/styles.ts). On a phone
   * the drawer and its button stay: they are the way out of the editor.
   */
  sidebarHidden?: boolean;
  /** Drop target for files dragged over the whole frame. */
  fileDrop?: { rootProps: Record<string, unknown>; overlay: ReactNode };
  /** Above both columns, over the whole frame: the Ctrl K palette. */
  overlay?: ReactNode;
  /**
   * Where the reader is (the view, the open document, the chat…). The phone's
   * drawer closes whenever it changes: picking anything in it has taken them there.
   */
  drawerKey?: string;
  /** The phone's drawer starts open (a static render; tests). */
  defaultDrawerOpen?: boolean;
};

/** Below this frame width the sidebar is a drawer, in a window that is wider than a phone's too. */
export const DRAWER_BELOW = 640;

export type VaultLayout = {
  /** The frame's width in px; 0 until it has been measured (and wherever nothing is laid out). */
  frameWidth: number;
  /** A phone, or as narrow: the sidebar is a drawer, not a column. */
  drawer: boolean;
  closeDrawer: () => void;
};

const Layout = createContext<VaultLayout>({ frameWidth: 0, drawer: false, closeDrawer: () => undefined });
export const useVaultLayout = (): VaultLayout => useContext(Layout);
/** The frame's width in px; 0 until it has been measured. */
export const useFrameWidth = (): number => useContext(Layout).frameWidth;

/** Whether a frame this wide holds the sidebar as a drawer. Unmeasured (0) is not a phone. */
export function isDrawerWidth(frameWidth: number): boolean {
  return frameWidth > 0 && frameWidth < DRAWER_BELOW;
}

/** The first guess before the frame is measured: the window, so a phone never paints the sidebar first. */
const initialWidth = () => (typeof window === "undefined" ? 0 : Math.round(window.innerWidth));

export const VAULT_SHELL_CSS = `
.vault-frame[data-drawer] { --vault-menu-gap: 40px; }
/* Upright the frame ends at the edge of the screen: what is at its bottom stays
   clear of the phone's own bar. On its side Connect's page sees to that. */
@media (width < 40rem) {
  .vault-frame[data-drawer] { box-sizing: border-box; padding-bottom: env(safe-area-inset-bottom); }
}
/* iOS enlarges the page for a field whose letters are smaller than 16px, and
   doesn't go back by itself. Only iPhones and iPads know
   -webkit-touch-callout. */
@supports (-webkit-touch-callout: none) {
  :is(.vault-frame, .vault-confirm, .bai-intake) :is(input:not([type="checkbox"], [type="radio"], [type="range"], [type="color"], [type="file"]), textarea, select):not(.text-xl) {
    font-size: 16px !important;
  }
}
/* iOS blurs what lies at the upper edge of a page, unless something fixed or
   sticky with a colour is there. The vault has no heading, so this strip is it.
   Only iPhones and iPads know -webkit-touch-callout. */
.vault-edge { display: none; }
@supports (-webkit-touch-callout: none) {
  .vault-frame[data-drawer] > .vault-edge { display: block; position: fixed; top: 0; left: 0; right: 0; height: 12px; background: var(--bai-bg); pointer-events: none; }
}
.vault-menu-fab {
  position: absolute; z-index: 40; top: max(6px, env(safe-area-inset-top)); left: max(8px, env(safe-area-inset-left));
  display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px;
  border: 1px solid var(--bai-border); background: color-mix(in srgb, var(--bai-surface) 84%, transparent);
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); box-shadow: ${role("raise")};
  color: var(--bai-text-secondary); cursor: pointer;
}
.vault-menu-fab::before { content: ""; position: absolute; inset: -4px; }
.vault-menu-fab:hover { color: var(--bai-text); background: var(--bai-hover); }
.vault-menu-fab:focus-visible { outline: 2px solid var(--bai-accent); outline-offset: 2px; }
/* A dialog of a hosted editor lies in that editor's own layer, under the button. */
.vault-frame:has(.sow [aria-modal="true"]) .vault-menu-fab { visibility: hidden; }
/* Where it lies and how it moves: lib/phone/phone-sidebar.ts. In the page only while open: closed, nothing of it can be found, focused or measured (the landing's tour reads sizes). */
.vault-drawer { width: min(320px, 86%); padding-top: env(safe-area-inset-top); background: ${role("rail")}; box-shadow: ${role("shadow")}; }
.vault-drawer > .vault-sidebar { border-right: 0; }
/* A document editor brings its own toolbar to the top: the button gets a band of its own above it. */
.vault-frame[data-drawer] .vault-editor-pane { padding-top: 48px; }
`;

export function VaultShell({
  children,
  sidebar,
  sidebarWidth,
  sidebarHidden = false,
  fileDrop,
  overlay,
  drawerKey,
  defaultDrawerOpen = false,
}: VaultShellProps) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameWidth, setFrameWidth] = useState(initialWidth);
  useEffect(() => {
    const el = frameRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) =>
      setFrameWidth(Math.round(entries[0]?.contentRect.width ?? 0)),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const phone = usePhone();
  const drawer = sidebar !== undefined && (phone || (!sidebarHidden && isDrawerWidth(frameWidth)));
  const column = sidebar !== undefined && !sidebarHidden && !drawer;
  const [open, setOpen] = useState(defaultDrawerOpen);
  const fabRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const openDrawer = useCallback(() => setOpen(true), []);
  const closeDrawer = useCallback(() => setOpen(false), []);
  const {
    stage,
    page: pageRef,
    drawer: overlayRef,
    behind,
  } = usePhoneSidebar({ on: drawer, open, onOpen: openDrawer, onClose: closeDrawer });

  // Picking anything in the drawer takes the reader somewhere: it closes. So does a wider frame.
  const firstKey = useRef(true);
  useEffect(() => {
    if (firstKey.current) {
      firstKey.current = false;
      return;
    }
    setOpen(false);
  }, [drawerKey, drawer]);
  // Open: focus moves into it, Escape closes it — unless a menu inside is taking Escape.
  useEffect(() => {
    if (!open) return;
    const panel = drawerRef.current;
    panel?.querySelector<HTMLElement>("button, [href], input")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || panel?.querySelector('[role="menu"]')) return;
      e.preventDefault();
      setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  // Gone again: focus goes back to the button, unless something that opened has taken it.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) wasOpen.current = true;
    if (stage !== null || !wasOpen.current) return;
    wasOpen.current = false;
    if (!document.activeElement || document.activeElement === document.body)
      fabRef.current?.focus({ preventScroll: true });
  }, [open, stage]);

  const layout = useMemo(() => ({ frameWidth, drawer, closeDrawer }), [frameWidth, drawer, closeDrawer]);
  const columnStyle = {
    gridColumn: 1,
    gridRow: 1,
    minHeight: 0,
    minWidth: 0,
    ...(sidebarWidth !== undefined
      ? { "--vault-sidebar-w": `${sidebarWidth}px` }
      : null),
  } as CSSProperties;

  return (
    <Layout.Provider value={layout}>
      <div
        ref={frameRef}
        data-vault-hosts-editor={sidebarHidden ? "" : undefined}
        data-drawer={drawer ? "" : undefined}
        className="vault-frame"
        style={{
          display: "grid",
          position: "relative",
          height: "100%",
          overflow: "hidden",
          gridTemplateColumns: column ? "auto minmax(0, 1fr)" : "minmax(0, 1fr)",
          gridTemplateRows: "minmax(0, 1fr)",
        }}
        {...fileDrop?.rootProps}
      >
        <style aria-hidden="true">{VAULT_CONTROLS_CSS}</style>
        <style aria-hidden="true">{VAULT_SHELL_CSS}</style>
        <div aria-hidden="true" className="vault-edge" />
        {fileDrop?.overlay}
        {column && (
          <div className="vault-sidebar-col" style={columnStyle}>
            {sidebar}
          </div>
        )}
        <div
          ref={pageRef}
          inert={behind}
          className={
            sidebarHidden
              ? // Deliberately no z-index: it would open a stacking context
                // and trap the hosted editor's rail toggle under its layers.
                "relative min-w-0 overflow-hidden"
              : "vault-content min-w-0 overflow-auto"
          }
          style={{ gridColumn: column ? 2 : 1, gridRow: 1, minHeight: 0 }}
        >
          {children}
        </div>
        {drawer && (
          <>
            <button
              ref={fabRef}
              type="button"
              className="vault-menu-fab"
              aria-label="Open the menu"
              aria-expanded={open}
              aria-controls={open ? "vault-drawer" : undefined}
              inert={behind}
              onClick={openDrawer}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h16M4 12h16M4 17h10" />
              </svg>
            </button>
            <div data-app-place="">
              {stage && (
                <div
                  ref={overlayRef}
                  inert={stage === "leaving"}
                  data-app-sidebar={stage}
                  role="dialog"
                  aria-modal="true"
                  aria-label="Menu"
                >
                  <button type="button" data-app-dim tabIndex={-1} aria-label="Close the menu" onClick={closeDrawer} />
                  <div ref={drawerRef} id="vault-drawer" data-app-drawer className="vault-drawer">
                    {sidebar}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
        {overlay}
      </div>
    </Layout.Provider>
  );
}
