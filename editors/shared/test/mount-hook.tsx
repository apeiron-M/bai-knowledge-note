import "./browser-globals.js";
import { StrictMode, act, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { onTestFinished, vi } from "vitest";

export function update(run: () => void | Promise<void>) {
  return act(async () => {
    await run();
  });
}

/** A real React root for hooks that render no DOM. Only committed values count. */
export async function mountHook<P, T>(useValue: (props: P) => T, initial: NoInfer<P>) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const ownerDocument = Object.assign(new EventTarget(), { defaultView: { HTMLIFrameElement: class {} } });
  const container = Object.assign(new EventTarget(), { ownerDocument, nodeType: 1, tagName: "DIV" });
  const root = createRoot(container as unknown as HTMLElement);
  const commits: T[] = [];
  function Probe({ input }: { input: P }) {
    const value = useValue(input);
    useLayoutEffect(() => {
      commits.push(value);
    });
    return null;
  }
  onTestFinished(async () => {
    await update(() => root.unmount());
    vi.unstubAllGlobals();
  });
  const render = (input: P) => update(() => {
    root.render(<StrictMode><Probe input={input} /></StrictMode>);
  });
  await render(initial);
  return { render, commits, current: () => commits[commits.length - 1] };
}
