/**
 * "Turn a source into notes", for a bot: the source page's own "Queue for
 * processing" and "Process again". It is what remains to be done when a source
 * was only kept, couldn't be queued, or failed on the way.
 */
import type { PipelineTask } from "document-models/pipeline-queue";
import { latestTaskFor, openTaskFor } from "../../editors/source-editor/lib/queue-status.js";
import type { AssistantAnswer } from "./assistant.js";
import { apply, idFor, readDocument, shorten, textOf, vaultNodes, type ChangeContext, type ChangePlan, type PlanContext } from "./changes-write.js";
import { dayOf, FAILED_TASK, QUEUE_TYPE, standsStill, tasksIn } from "./queue.js";

export interface QueueTodo {
  sourceId: string;
  title: string;
  queueId: string;
}

const NO_NOTES_YET = "It has no notes yet: they come once the queue is worked through, which can take a while and can fail.";

/**
 * What a card says of it. Not how the queue stands: that changes by itself, and
 * a card whose lines have changed when somebody presses it isn't carried out.
 * The answer says it (`enqueue`).
 */
export const INTO_QUEUE = "Goes into the vault's queue, to be turned into notes";

/** What the queue holds; nothing when it can't be read, which hinders nobody from adding to it. */
export const readQueue = async (ctx: PlanContext, queueId: string) => tasksIn((await readDocument(ctx, queueId).catch(() => null))?.state);

/** Puts a source into the queue, and says how that ended, to go after "The source “…” is in the vault". */
export async function enqueue(ctx: ChangeContext, { sourceId, title, queueId }: QueueTodo): Promise<{ text: string; follow?: Queued }> {
  const follow = { sourceId, queueId, title: shorten(title, 200), since: ctx.now };
  const at = new Date(ctx.now).toISOString();
  try {
    await apply(ctx, queueId, [
      { type: "ADD_TASK", input: { id: idFor(ctx.changeId, "task"), taskType: "claim", target: title, documentRef: sourceId, createdAt: at } },
    ]);
  } catch {
    return { text: ", but it could not be queued, so no notes are made from it yet. A bot can try that again, or somebody opens it and presses “Queue for processing”." };
  }
  try {
    await apply(ctx, sourceId, [{ type: "SET_SOURCE_STATUS", input: { status: "EXTRACTING" } }]);
  } catch {
    return { text: " and in the queue, but it still looks as if it weren't queued. Don't queue it again.", follow };
  }
  const still = standsStill(await readQueue(ctx, queueId), ctx.now);
  return { text: ` and in the queue to be turned into notes. ${NO_NOTES_YET}${still ? ` ${still}` : ""}`, follow };
}

/** What `follow` needs to know, as JSON. */
export type Queued = QueueTodo & { since: number };
/** After this it is left alone: a queue can take hours, and the chat gives up a little later. */
const LONG_MS = 13 * 60_000;

/**
 * How it went on with a source after a card put it into the queue; Power Chat
 * asks for some minutes and shows it on the card. A queue that is slow is no
 * failure: the card did what it said.
 */
export async function followQueue(given: unknown, ctx: PlanContext): Promise<{ state: "WAITING" | "WELL" | "STUCK"; text: string }> {
  const { sourceId, queueId, title, since } = given as Queued;
  const [source, queue] = await Promise.all([readDocument(ctx, sourceId), readDocument(ctx, queueId)]);
  if (!source || !queue) throw new Error("The vault can't be read right now.");
  const says = `“${shorten(title, 100)}”`;
  const { status: stage, extractedClaims } = source.state.global as { status?: string; extractedClaims?: unknown[] | null };
  const tasks = tasksIn(queue.state) as PipelineTask[];
  const task = latestTaskFor(tasks, sourceId);
  if (task?.status === "FAILED" || task?.status === "BLOCKED") {
    const what = task.status === "FAILED" ? "turning it into notes failed" : "it is blocked in the queue";
    return { state: "STUCK", text: `The source ${says} is in the vault, but ${what}. People see why in the vault's processing queue, and try again there.` };
  }
  if (task?.status === "DONE" || stage === "EXTRACTED") {
    const count = extractedClaims?.length ?? 0;
    const made = count === 0 ? "worked through, without a note coming of it" : `turned into ${count === 1 ? "1 note" : `${count.toLocaleString("en")} notes`}`;
    return { state: "WELL", text: `The source ${says} was ${made}.` };
  }
  const still = standsStill(tasks, ctx.now);
  if (task && !still && ctx.now - since < LONG_MS) {
    return { state: "WAITING", text: `The source ${says} is in the vault and ${task.status === "IN_PROGRESS" ? "is being turned into notes" : "waits in the queue to be turned into notes"}.` };
  }
  return { state: "WELL", text: `The source ${says} is in the vault${task ? " and in the queue to be turned into notes, which can take a while" : ""}.${still ? ` ${still}` : ""}` };
}

async function plan(args: Record<string, unknown>, ctx: PlanContext): Promise<ChangePlan<QueueTodo>> {
  const nodes = await vaultNodes(ctx);
  const sourceId = textOf(args.source);
  if (!sourceId) throw new Error("Say which source, by its id.");
  if (nodes.find(({ id }) => id === sourceId)?.documentType !== "bai/source") throw new Error("That isn't a source of this vault. Look it up again.");
  const queueId = nodes.find(({ documentType }) => documentType === QUEUE_TYPE)?.id;
  if (!queueId) throw new Error("This vault has no queue. Open it in its app once, then try again.");
  const [source, queue] = await Promise.all([readDocument(ctx, sourceId), readDocument(ctx, queueId)]);
  if (!source || !queue) throw new Error("The vault can't be read right now.");
  const { title: called, status } = source.state.global as { title?: string | null; status?: string };
  const title = called?.trim() || source.name || "Untitled";
  const says = `“${shorten(title, 100)}”`;
  if (status === "EXTRACTED") throw new Error(`Notes were already taken from ${says}.`);
  if (status === "ARCHIVED") throw new Error(`${says} is archived. Somebody has to bring it back in the vault first.`);
  const tasks = tasksIn(queue.state) as PipelineTask[];
  const open = openTaskFor(tasks, sourceId);
  if (open?.status === "BLOCKED") throw new Error(`${says} is blocked in the queue. People see why in the vault's processing queue, and free it there.`);
  if (open) throw new Error([`${says} is in the queue already, since ${dayOf(open.createdAt)}.`, standsStill(tasks, ctx.now)].filter(Boolean).join(" "));
  const last = latestTaskFor(tasks, sourceId);
  return {
    title: `Queue the source “${shorten(title, 90)}”`,
    lines: [
      { label: "Source", after: shorten(title, 2_000) },
      { label: "So far", after: last?.status === "FAILED" ? `${FAILED_TASK} (${dayOf(last.updatedAt)})` : "Kept, and not in the queue" },
      { label: "Processing", after: INTO_QUEUE },
    ],
    touches: [sourceId, queueId],
    basis: JSON.stringify([queueId, status, last?.id ?? null, last?.status ?? null]),
    todo: { sourceId, title, queueId },
  };
}

async function run(todo: QueueTodo, ctx: ChangeContext): Promise<AssistantAnswer & { follow?: Queued }> {
  if (openTaskFor(await readQueue(ctx, todo.queueId), todo.sourceId)) throw new Error(`“${shorten(todo.title, 100)}” is in the queue already. Nothing was done.`);
  const { text, ...more } = await enqueue(ctx, todo);
  return { text: `The source “${shorten(todo.title, 100)}” is in the vault${text}`, documents: [{ id: todo.sourceId, title: todo.title }], ...more };
}

export const queueSource = {
  name: "queue_source",
  label: "Turn a source into notes",
  about: "Puts a source that is in the vault already into the queue to be turned into notes, for the first time or after it failed.",
  description:
    "Queues a source that is in the vault already to be turned into notes: one that was only kept, couldn't be queued, or whose last try failed. add_source queues a new one by itself. Look first with read_document: queue.status is NOT_QUEUED or FAILED then. Why a try failed is only in the vault's processing queue; if it fails again, a person has to look there. The notes come later, not with this.",
  parameters: {
    type: "object",
    properties: { source: { type: "string", description: "The documentId of the source, from list_sources." } },
    required: ["source"],
  },
  careful: false,
  plan,
  run: (todo: unknown, ctx: ChangeContext) => run(todo as QueueTodo, ctx),
  follow: followQueue,
};
