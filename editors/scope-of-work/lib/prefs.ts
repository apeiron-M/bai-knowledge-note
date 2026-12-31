/** Browser-local chrome prefs for the Scope of Work editor. Not document state. */

export type InspectorLayout = "modal" | "sidebar";

const INSPECTOR_LAYOUT_KEY = "sow:inspector-layout";

/** Default is modal. Only an explicit "sidebar" choice docks the inspector. */
export function readInspectorLayout(): InspectorLayout {
  try {
    return globalThis.localStorage.getItem(INSPECTOR_LAYOUT_KEY) === "sidebar"
      ? "sidebar"
      : "modal";
  } catch {
    return "modal";
  }
}

export function writeInspectorLayout(layout: InspectorLayout): void {
  try {
    globalThis.localStorage.setItem(INSPECTOR_LAYOUT_KEY, layout);
  } catch {
    // a blocked localStorage only loses the memory of the preference
  }
}

const RAIL_OPEN_KEY = "sow:rail-open";

/** A phone, upright or on its side: the outline lies over the page (see `styles.ts`). */
export const PHONE =
  "(max-width:700px), (pointer:coarse) and (max-width:767px), (pointer:coarse) and (max-height:480px)";

export function onPhone(): boolean {
  return globalThis.matchMedia?.(PHONE).matches ?? false;
}

/**
 * Outline rail starts open. Only an explicit "0" hides it. On a phone it covers
 * the page, so there it always starts closed and nothing is remembered.
 */
export function readRailOpen(): boolean {
  if (onPhone()) return false;
  try {
    return globalThis.localStorage.getItem(RAIL_OPEN_KEY) !== "0";
  } catch {
    return true;
  }
}

export function writeRailOpen(open: boolean): void {
  if (onPhone()) return;
  try {
    globalThis.localStorage.setItem(RAIL_OPEN_KEY, open ? "1" : "0");
  } catch {
    // a blocked localStorage only loses the memory of the preference
  }
}
