/**
 * For somebody Connect still shows as signed in, while the server no longer
 * takes their sign-in: one lasts a week. No admin can help with that, only
 * signing in again.
 *
 * This file is the same in every app of workOS that has it.
 */
import {
  openRenown,
  showPHModal,
  useRenownLoginMethods,
} from "@powerhousedao/reactor-browser";
import { useCallback, useEffect, useRef } from "react";

/** One refusal may be in passing, so it is asked again after this long. */
const SURE_AFTER_MS = 2_000;
/** How often it is asked whether the sign-in counts again. */
const AGAIN_MS = 5_000;
/** The page loads anew for this at most this often. */
const RELOAD_EVERY_MS = 60_000;
const RELOADED = "workos:signed-in-again";

/** Asks a second time before it says that the sign-in of this person has ended. */
export async function askTwice<T extends { kind: string }>(
  ask: () => Promise<T>,
  isSignedIn: boolean,
): Promise<T> {
  const first = await ask();
  if (!isSignedIn || first.kind !== "anonymous") return first;
  await new Promise((done) => setTimeout(done, SURE_AFTER_MS));
  return ask();
}

/** Signs in as Connect's own button does: in the page where it can, else at Renown. */
export function useSignInAgain(): () => void {
  const methods = useRenownLoginMethods();
  return useCallback(() => {
    if (methods.length > 0) showPHModal({ type: "login" });
    else openRenown();
  }, [methods]);
}

/** Whether the page may load anew now: a server that changes its mind mustn't make it go round in circles. */
export function mayReload(
  storage: Pick<Storage, "getItem" | "setItem">,
  now = Date.now(),
): boolean {
  try {
    if (now - Number(storage.getItem(RELOADED) ?? 0) < RELOAD_EVERY_MS)
      return false;
    storage.setItem(RELOADED, String(now));
    return true;
  } catch {
    return false;
  }
}

/**
 * While `ended`, asks every few seconds whether the server takes the sign-in
 * again, and loads the page anew when it does: what was refused before stays
 * closed until then, here and in Connect.
 */
export function useOpenWhenAccepted(
  ended: boolean,
  ask: () => Promise<{ kind: string }>,
): void {
  const latest = useRef(ask);
  useEffect(() => {
    latest.current = ask;
  });
  useEffect(() => {
    if (!ended) return;
    let asking = false;
    let over = false;
    const again = async () => {
      if (asking || over || document.hidden) return;
      asking = true;
      const { kind } = await latest.current().catch(() => ({ kind: "" }));
      asking = false;
      if (!over && kind === "allowed" && mayReload(sessionStorage))
        location.reload();
    };
    const look = () => void again();
    const timer = setInterval(look, AGAIN_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      over = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [ended]);
}
