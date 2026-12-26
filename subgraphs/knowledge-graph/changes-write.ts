/**
 * How a change that a bot proposes gets into the vault: what an offer's
 * `changes` are made of (assistant.ts), and the one way in which they add a
 * document.
 *
 * Everything goes through the caller's `ask` and `change`, so the Switchboard
 * decides at that moment what the bot's owner may do. It has no mutation that
 * creates a document, fills it and files it in one go, and `executeBatch` runs
 * on after a job that failed. So the steps run one after the other, the first
 * failure ends them, and what was made until then is deleted again.
 */
import { createHash } from "node:crypto";
import { deriveDocumentId, hasDerivedDocumentId, type PHDocumentHeader } from "document-model";
import { DOC_QUERY, documentFrom, type RawDocument } from "../../editors/shared/document-query.js";
import { toEnvelopes, type EnvelopeInput } from "../../editors/shared/action-envelope.js";
import { folderPaths } from "../http/lib/vault-folders.js";
import type { AssistantContext } from "./assistant.js";

/** What Power Chat passes to `plan`, on top of what a tool gets. */
export interface PlanContext extends AssistantContext {
  now: number;
}

export interface ChangePlan<T> {
  title: string;
  lines: { label: string; before?: string; after: string }[];
  /** Documents that it changes, and the drive if it makes one: whoever lets it happen has to have the right. */
  touches: string[];
  /** Has to be the same when it runs. */
  basis: string;
  todo: T;
}

export interface ChangeContext extends PlanContext {
  /** A mutation in the owner's name. Rejects on any error. */
  change(subgraph: string | null, mutation: string, variables?: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Names, for the vault's own fields. */
  by: { bot: string; owner: string; asker: string; decided: string };
  /** The same for a second run of the same change, and for no other. */
  changeId: string;
}

export interface DriveNode {
  id: string;
  name: string;
  kind: string;
  documentType?: string;
  parentFolder?: string | null;
}

/** The longest text of one line on the card, and how many lines a card has. */
const LINE_LETTERS = 2_000;
const CARD_LINES = 30;
/** What a plan may hold as JSON, with some room for the rest of it. */
const TODO_LETTERS = 195_000;

const CREATE = `mutation AddDocument($document: JSONObject!, $drive: String!) {
  createDocument(document: $document, parentIdOrSlug: $drive) { id }
}`;
const APPLY = `mutation Apply($jobs: [ExecutionJobInput!]!) {
  executeBatch(jobs: $jobs) { jobs { job { status result error } } }
}`;
const DELETE = `mutation Remove($id: String!) { deleteDocument(idOrSlug: $id) }`;

/** Something people read as it is: why a change can't be done, or what came of it. */
const no = (text: string, cause?: unknown) => new Error(text, { cause });

export const shorten = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text);

/** A text of the AI, without spaces around it; null when there is none. */
export function textOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Always the same id for the same part of the same change. */
export function idFor(changeId: string, part: string): string {
  const hex = createHash("sha256").update(JSON.stringify([changeId, part])).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Who made it, as the vault shows it. */
export function madeBy({ bot, asker, decided }: ChangeContext["by"]): string {
  const forWhom = asker ? `, for ${asker}` : "";
  const byWhom = decided && decided !== asker ? `, allowed by ${decided}` : "";
  return `${bot} (bot)${forWhom}${byWhom}`;
}

/** The card's lines: what is to say about it, then the text that is kept, whole as far as there is room. */
export function cardLines(about: { label: string; after: string | null | undefined }[], text: string): ChangePlan<never>["lines"] {
  const lines = about.flatMap(({ label, after }) => (after ? [{ label, after: shorten(after, LINE_LETTERS) }] : []));
  const parts: string[] = [];
  const room = CARD_LINES - lines.length - 1;
  for (let at = 0; at < text.length && parts.length < room; at += LINE_LETTERS) parts.push(text.slice(at, at + LINE_LETTERS));
  const missing = text.length - parts.join("").length;
  return [
    ...lines,
    ...parts.map((after, i) => ({ label: parts.length === 1 ? "Text" : `Text, part ${i + 1}`, after })),
    ...(missing > 0 ? [{ label: "Not shown here", after: `${missing} more letters of the text` }] : []),
  ];
}

/** Refuses what is too long to be kept with the proposal. */
export function fits(todo: unknown): void {
  if (JSON.stringify(todo).length > TODO_LETTERS) throw no("That is too long to add from the chat. Add it in the vault's app, or in parts.");
}

/** A document as it is now; null when there is none. */
export async function readDocument(ctx: AssistantContext, id: string): Promise<RawDocument | null> {
  const doc = documentFrom(id, { data: await ctx.ask(null, DOC_QUERY, { id }) });
  const isDeleted = (doc?.state.document as { isDeleted?: boolean } | undefined)?.isDeleted === true;
  return isDeleted ? null : doc;
}

/** Everything in the vault, read now and not from what the tools kept. */
export async function vaultNodes(ctx: AssistantContext): Promise<DriveNode[]> {
  const drive = await readDocument(ctx, ctx.driveId).catch((error: unknown) => {
    throw no("The vault can't be read right now.", error);
  });
  const nodes = (drive?.state.global as { nodes?: DriveNode[] } | undefined)?.nodes;
  if (!nodes) throw no("The vault can't be read right now.");
  return nodes;
}

/** The folder the vault keeps such documents in. */
export function folderAt(nodes: DriveNode[], path: string): string {
  const id = folderPaths(nodes).get(path);
  if (!id) throw no("This vault isn't set up yet. Open it in its app once, then try again.");
  return id;
}

/** One write to one document. Rejects when any part of it wasn't taken. */
export async function apply(ctx: ChangeContext, documentId: string, actions: EnvelopeInput[]): Promise<void> {
  const scope = actions[0].scope ?? "global";
  const { executeBatch } = (await ctx.change(null, APPLY, {
    jobs: [{ key: "write", documentIdOrSlug: documentId, scope, branch: "main", actions: toEnvelopes(actions), dependsOn: [] }],
  })) as {
    executeBatch: {
      jobs: { job: { status: string; error?: string | null; result?: { allApplied?: boolean; actions?: { message?: string }[] } | null } }[];
    };
  };
  const { status, error, result } = executeBatch.jobs[0].job;
  if (status === "READ_READY" && result?.allApplied === true) return;
  throw new Error(error || (result?.actions?.find((a) => a.message)?.message ?? `the write ended as ${status}`));
}

export interface NewDocument {
  /** What it is for people: "source", "note". */
  kind: string;
  title: string;
  /** Fresh from its model. */
  draft: { header: PHDocumentHeader };
  name: string;
  /** When it was planned: its id is made from it as well. */
  at: string;
  folderId: string;
  /** Set when the folder is new as well. */
  newFolder?: { name: string; parentFolder: string };
  /** What gives it its content, each a write of its own. */
  writes: (id: string) => EnvelopeInput[][];
}

/**
 * The header of a document that a second run would make again. The reactor
 * takes an id only if it follows from the rest of the header, so that has to
 * be the same in both runs. It never takes an id twice, not even of a
 * document that was deleted.
 */
function headerFor(changeId: string, { kind, draft, name, at }: NewDocument): PHDocumentHeader {
  const nonce = idFor(changeId, kind);
  const header = { ...draft.header, id: nonce, name, createdAtUtcIso: at, lastModifiedAtUtcIso: at, sig: { ...draft.header.sig, nonce } };
  if (!hasDerivedDocumentId(draft.header)) return header;
  const { documentType, protocolVersions = {} } = header;
  return { ...header, id: deriveDocumentId({ documentType, createdAtUtcIso: at, nonce, protocolVersions }) };
}

/**
 * Adds a document with its content to a folder, wholly or not at all. The
 * error says so if something was left behind after all.
 */
export async function addDocument(ctx: ChangeContext, made: NewDocument): Promise<string> {
  const { kind, title, draft, folderId, newFolder } = made;
  const header = headerFor(ctx.changeId, made);
  const { id } = header;
  try {
    await ctx.change(null, CREATE, { document: { ...draft, header }, drive: ctx.driveId });
    for (const actions of made.writes(id)) await apply(ctx, id, actions);
    await apply(ctx, ctx.driveId, [
      ...(newFolder ? [{ type: "ADD_FOLDER", input: { id: folderId, ...newFolder } }] : []),
      { type: "MOVE_NODE", input: { srcFolder: id, targetParentFolder: folderId } },
    ]);
    const placed = (await vaultNodes(ctx)).find((node) => node.id === id);
    if (placed?.parentFolder !== folderId) throw new Error(`the ${kind} isn't in its folder`);
    return id;
  } catch (error) {
    // Then it is of another run, and stays as that one leaves it.
    if (/already exists/.test(String(error))) throw no(`This was tried before. Look in the vault for the ${kind} “${title}”.`, error);
    throw await undo(ctx, made, id, error);
  }
}

/** Deletes what a run that failed has made, and says what is left. */
async function undo(ctx: ChangeContext, { kind, title, folderId, newFolder }: NewDocument, id: string, cause: unknown): Promise<Error> {
  const reason = /forbidden|permission|unauthori[sz]ed|unauthenticated/i.test(String(cause))
    ? "The bot's owner has no right to write there."
    : "The vault didn't take it.";
  try {
    const wasMade = await readDocument(ctx, id).catch(() => null);
    if (wasMade) await ctx.change(null, DELETE, { id });
    // Nobody answered: it may still be made after this.
    else if (/in time|timed? ?out|abort|stopped/i.test(String(cause))) throw cause;
    const nodes = await vaultNodes(ctx);
    if (newFolder && nodes.some((node) => node.id === folderId)) {
      await apply(ctx, ctx.driveId, [{ type: "DELETE_NODE", input: { id: folderId } }]);
    }
    if (nodes.some((node) => node.id === id)) throw new Error("it is still in the vault");
    return no(`${reason} Nothing was added.`, cause);
  } catch {
    return no(`${reason} It stopped halfway: an unfinished ${kind} “${title}” may be in the vault. Look there before you try again.`, cause);
  }
}
