/**
 * What the vault's queue says about a source, for a bot. A source in the queue
 * is no notes yet: something has to work through the queue (the desktop app, a
 * workflow, somebody's agent), and on a server that may be nobody. So nothing
 * here promises notes, and a queue that stands still is called that.
 */
import type { PipelineTask } from "document-models/pipeline-queue";
import { latestTaskFor } from "../../editors/source-editor/lib/queue-status.js";
import { ABANDONED_AFTER_MS } from "../http/lib/reconcile.js";

export const QUEUE_TYPE = "bai/pipeline-queue";
export const FAILED_TASK = "The last try to turn it into notes failed";

type Task = Pick<PipelineTask, "taskType" | "status" | "currentPhase" | "documentRef" | "createdAt" | "updatedAt" | "handoffs">;

const at = (time: string | null | undefined) => Date.parse(time ?? "") || 0;
export const dayOf = (time: string | null | undefined) => (at(time) ? new Date(at(time)).toISOString().slice(0, 10) : "an unknown day");

export const tasksIn = (state: unknown): Task[] => (state as { global?: { tasks?: Task[] } } | undefined)?.global?.tasks ?? [];

/** Says so when sources wait and nothing has worked on any for longer than a step ever takes; null otherwise. */
export function standsStill(tasks: readonly Task[], now: number): string | null {
  const waiting = tasks.filter(({ status, updatedAt, createdAt }) => status === "PENDING" && now - at(updatedAt ?? createdAt) > ABANDONED_AFTER_MS);
  const last = Math.max(0, ...tasks.map(({ updatedAt }) => at(updatedAt)));
  if (waiting.length === 0 || now - last <= ABANDONED_AFTER_MS) return null;
  const since = last ? `since ${new Date(last).toISOString().slice(0, 10)}` : "so far";
  return `Nothing has worked through the queue ${since}, and ${waiting.length === 1 ? "one source waits" : `${waiting.length} sources wait`} there. Somebody who looks after the vault has to see to that.`;
}

/** How it stands with one source, beside what the source itself says. */
export function queueStanding(tasks: readonly Task[], sourceId: string, now: number): Record<string, unknown> {
  const task = latestTaskFor(tasks, sourceId);
  if (!task) return { status: "NOT_QUEUED" };
  const { status, currentPhase, createdAt } = task;
  const { updatedAt } = task as Task;
  const isWaiting = status === "PENDING" || status === "IN_PROGRESS";
  return { status, phase: currentPhase, queuedAt: createdAt, lastChangedAt: updatedAt, note: isWaiting ? standsStill(tasks, now) : null };
}
