import type { PipelineTask } from "document-models/pipeline-queue";

/**
 * What the source editor says about a source's place in the processing queue. Read from the queue's own task
 * (not a local flag), so it is right after a reload and for sources queued anywhere. Pure, so it is tested
 * without rendering the editor.
 */

/** On the web, a source still waiting at the first phase with no handoff this long after it was queued is called out. */
export const STUCK_AFTER_MS = 600_000;

export type QueueTask = Pick<PipelineTask, "taskType" | "status" | "currentPhase" | "documentRef" | "createdAt" | "handoffs">;

/** Where the vault runs: the desktop app, the browser vault (Try on web), or a server (Connect). */
export type QueueHost = "desktop" | "browser" | "server";
/** The browser vault's AI, as its pipeline reports it. */
export type QueueAi = "ready" | "no-ai" | "unreachable" | "refused" | "working";

/** In the browser vault, why an open task waits — whatever its phase — when the AI cannot work. */
const AI_WAITING: Partial<Record<QueueAi, string>> = {
  "no-ai": "Waiting for your AI — connect one in Ask",
  unreachable: "Can't reach your AI — check it is running and allows this page",
  refused: "Your AI refused the key — check it in Ask",
};

const OPEN = new Set<string>(["PENDING", "IN_PROGRESS", "BLOCKED"]);

const PHASE_WORDS: Record<string, string> = {
  create: "extracting notes",
  reflect: "connecting notes",
  reweave: "placing notes in topics",
  verify: "checking notes",
};

const queuedAt = (t: Pick<QueueTask, "createdAt">) => Date.parse(t.createdAt) || 0;

/** The source's newest open claim task (PENDING, IN_PROGRESS or BLOCKED); an old failed one never counts. */
export function openTaskFor<T extends QueueTask>(tasks: readonly T[], sourceId: string): T | undefined {
  let best: T | undefined;
  for (const t of tasks) {
    if (t.documentRef !== sourceId || t.taskType !== "claim" || !OPEN.has(t.status)) continue;
    if (!best || queuedAt(t) > queuedAt(best)) best = t;
  }
  return best;
}

/** The line under the source's actions, or null when nothing is open. */
export function queueStatusLine(task: QueueTask | undefined, opts: { host: QueueHost; ai?: QueueAi; now: number }): string | null {
  if (!task) return null;
  if (task.status === "BLOCKED") return "Processing is blocked — see Processing queue";
  // A task the AI stopped working on mid-run waits too: the line says why, not "Processing".
  const waiting = opts.host === "browser" && opts.ai ? AI_WAITING[opts.ai] : undefined;
  if (waiting) return waiting;
  const atCreate = !task.currentPhase || task.currentPhase === "create";
  if (task.status === "PENDING" && atCreate) {
    if (opts.host === "desktop") return "Queued — the app processes it in the background";
    if (opts.host === "browser") return "Queued — your AI starts in a moment";
    const stuck = task.handoffs.length === 0 && opts.now - queuedAt(task) >= STUCK_AFTER_MS;
    return stuck
      ? "Queued for processing — nothing has started it yet. Sources may not be processed on their own in this vault: an AI agent can do it (see Help, AI agent)."
      : "Queued for processing";
  }
  const words = task.currentPhase ? PHASE_WORDS[task.currentPhase] : undefined;
  return words ? `Processing — ${words}` : "Processing";
}

/** The source's newest claim task, whatever its status. */
export function latestTaskFor<T extends QueueTask>(tasks: readonly T[], sourceId: string): T | undefined {
  let best: T | undefined;
  for (const t of tasks) {
    if (t.documentRef !== sourceId || t.taskType !== "claim") continue;
    if (!best || queuedAt(t) > queuedAt(best)) best = t;
  }
  return best;
}

/** "Process again": the source's latest task failed, and none is open. */
export function processAgainOffered(tasks: readonly QueueTask[], sourceId: string): boolean {
  return latestTaskFor(tasks, sourceId)?.status === "FAILED" && !openTaskFor(tasks, sourceId);
}

/** The line beside "Process again". */
export function failedLine(reason: string | null): string {
  return reason ? `Not processed — ${reason}` : "Not processed";
}

/** The paste form's lede, by host. */
export function pasteLede(host: QueueHost): string {
  if (host === "desktop") return "Paste the text. Once added, the app turns it into notes in the background.";
  if (host === "browser") return "Paste the text. Once added, your AI turns it into notes.";
  return "Paste the text. Once added, it is queued to be turned into notes.";
}

/** "Add source": the source is added, and when the vault has a processing queue it is queued in the same press. */
export function ingestAndQueue(steps: { ingest: () => void; queue?: { addTask: () => void; markQueued: () => void } }): void {
  steps.ingest();
  if (!steps.queue) return;
  steps.queue.addTask();
  steps.queue.markQueued();
}
