/**
 * "Add a source", for a bot: what the vault's own Paste text and `POST sources`
 * do (subgraphs/http/routes/sources.ts), planned first and run once somebody
 * lets it happen (changes-write.ts).
 */
import { SourceV2 } from "../../document-models/source/family.js";
import { SourceTypeSchema } from "../../document-models/source/v2/schema.js";
import { sourceTypeWords } from "../../editors/knowledge-vault/lib/intake-model.js";
import { lintActions } from "../http/lib/lint/index.js";
import { folderPaths, VAULT_FOLDERS } from "../http/lib/vault-folders.js";
import { ingestActions, type SourceFields } from "../http/routes/sources.js";
import type { AssistantAnswer } from "./assistant.js";
import { enqueue, readQueue } from "./changes-queue.js";
import {
  addDocument,
  cardLines,
  fits,
  folderAt,
  idFor,
  madeBy,
  shorten,
  textOf,
  vaultNodes,
  type ChangeContext,
  type ChangePlan,
  type DriveNode,
  type PlanContext,
} from "./changes-write.js";
import { QUEUE_TYPE, standsStill } from "./queue.js";

const HOME = VAULT_FOLDERS["bai/source"];
const TYPES: readonly string[] = SourceTypeSchema.options;

export interface SourceTodo {
  fields: SourceFields;
  /** The folder's id; null when it is made with the source. */
  folderId: string | null;
  newFolder: string | null;
  queueId: string | null;
  plannedAt: string;
}

/** The day or the moment the AI gave, as the vault keeps it. */
function momentOf(given: string): string {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(given);
  const at = new Date(day ? `${given}T00:00:00.000Z` : given);
  // 2026-02-30 would become the 2nd of March.
  if (Number.isNaN(at.getTime()) || (day && !at.toISOString().startsWith(given))) {
    throw new Error(`“${shorten(given, 40)}” is not a date. Give the day it was published like 2026-12-24.`);
  }
  return at.toISOString();
}

function addressOf(given: string): string {
  if (!/^https?:\/\/\S+$/i.test(given) || !URL.canParse(given)) {
    throw new Error(`“${shorten(given, 80)}” is not a web address. It has to start with https://.`);
  }
  return given;
}

/** Where it goes: a folder there is, by its name or path below the sources, or a new one. */
function folderFor(nodes: DriveNode[], wanted: string | null): Pick<SourceTodo, "folderId" | "newFolder"> & { path: string } {
  const home = folderAt(nodes, HOME);
  const asked = wanted?.replace(/^\/?(sources(\/|$))?|\/+$/gi, "") ?? "";
  if (!asked) return { folderId: home, newFolder: null, path: "Sources" };
  const named = (path: string) => `Sources / ${path.slice(HOME.length + 1).replaceAll("/", " / ")}`;
  const below = [...folderPaths(nodes)].filter(([path]) => path.startsWith(`${HOME}/`));
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  const exact = below.filter(([path]) => same(path.slice(HOME.length + 1), asked));
  const found = exact.length ? exact : below.filter(([path]) => same(path.slice(path.lastIndexOf("/") + 1), asked));
  if (found.length > 1) {
    throw new Error(`There are several folders with that name: ${shorten(found.map(([path]) => named(path)).join(", "), 300)}. Say which one.`);
  }
  if (found.length === 1) return { folderId: found[0][1], newFolder: null, path: named(found[0][0]) };
  if (asked.includes("/")) throw new Error(`There is no folder “${shorten(asked, 100)}” in the sources.`);
  if (asked.length > 100) throw new Error("The folder's name is too long.");
  return { folderId: null, newFolder: asked, path: `Sources / ${asked} (new folder)` };
}

async function plan(args: Record<string, unknown>, ctx: PlanContext): Promise<ChangePlan<SourceTodo>> {
  const title = textOf(args.title)?.replace(/\s+/g, " ");
  if (!title) throw new Error("The source needs a title.");
  if (title.length > 300) throw new Error("The title is too long. Keep it under 300 letters.");
  const content = textOf(args.content);
  if (!content) throw new Error("There is no text to keep. A source is the text itself, not only a title or a link.");
  const sourceType = textOf(args.type) ?? "MANUAL_ENTRY";
  if (!TYPES.includes(sourceType)) throw new Error(`The vault has no sources of the type “${shorten(sourceType, 40)}”.`);
  const [author, url, published, description] = [args.author, args.url, args.published, args.description].map(textOf);
  if ([author, url, description].some((one) => one && one.length > 1_000)) {
    throw new Error("The author, the address or the description is too long. Keep each under 1,000 letters.");
  }
  const fields: SourceFields = {
    title,
    content,
    sourceType,
    ...(description ? { description } : {}),
    ...(author ? { author } : {}),
    ...(url ? { url: addressOf(url) } : {}),
    ...(published ? { publishedAt: momentOf(published) } : {}),
  };
  const plannedAt = new Date(ctx.now).toISOString();
  const wrong = lintActions("bai/source", undefined, ingestActions(fields, "", plannedAt, false)).at(0);
  if (wrong) {
    throw new Error(
      wrong.rule === "LITERAL_ESCAPE"
        ? "The text has \\n or \\t written out where a new line or a tab should be. Send it with real ones."
        : `The vault doesn't take this ${wrong.path.slice(wrong.path.lastIndexOf(".") + 1)}.`,
    );
  }

  const nodes = await vaultNodes(ctx);
  const { path, ...folder } = folderFor(nodes, textOf(args.folder));
  const queue = nodes.find((node) => node.documentType === QUEUE_TYPE);
  const queueId = args.process === false ? null : (queue?.id ?? null);
  const isDouble = nodes.some((node) => node.documentType === "bai/source" && node.name.toLowerCase() === title.toLowerCase());
  const todo: SourceTodo = { fields, ...folder, queueId, plannedAt };
  fits(todo);
  const still = queueId ? standsStill(await readQueue(ctx, queueId), ctx.now) : null;

  return {
    title: `Add the source “${shorten(title, 90)}”`,
    lines: cardLines(
      [
        { label: "Title", after: title },
        { label: "Already there", after: isDouble ? "The vault has a source with this title. This adds another one." : null },
        { label: "Type", after: sourceTypeWords(sourceType).one },
        { label: "Author", after: author },
        { label: "Address", after: url },
        { label: "Published", after: fields.publishedAt?.replace("T00:00:00.000Z", "") },
        { label: "Description", after: description },
        { label: "Folder", after: path },
        {
          label: "Processing",
          after: queueId
            ? "Goes into the vault's queue, to be turned into notes"
            : args.process === false
              ? "Is only kept, not put into the queue"
              : "Is only kept: this vault has no queue",
        },
        { label: "Please note", after: still },
      ],
      content,
    ),
    touches: [ctx.driveId, ...(queueId ? [queueId] : [])],
    basis: JSON.stringify([folder.folderId ?? path, queueId, isDouble]),
    todo,
  };
}

async function run({ fields, folderId, newFolder, queueId, plannedAt }: SourceTodo, ctx: ChangeContext): Promise<AssistantAnswer> {
  const at = new Date(ctx.now).toISOString();
  const nodes = await vaultNodes(ctx);
  if (folderId && !nodes.some((node) => node.id === folderId)) throw new Error("The folder is gone. Nothing was added.");
  const id = await addDocument(ctx, {
    kind: "source",
    title: fields.title,
    draft: SourceV2.utils.createDocument(),
    name: fields.title,
    at: plannedAt,
    folderId: folderId ?? idFor(ctx.changeId, "folder"),
    ...(newFolder ? { newFolder: { name: newFolder, parentFolder: folderAt(nodes, HOME) } } : {}),
    // Its place in the queue comes last: a task can't be taken back.
    writes: () => [ingestActions(fields, madeBy(ctx.by), at, false)],
  });
  const documents = [{ id, title: fields.title }];
  const added = `The source “${fields.title}” is in the vault`;
  if (!queueId) return { text: `${added}. It is only kept: no notes are made from it until somebody queues it.`, documents };
  return { text: `${added}${await enqueue(ctx, { sourceId: id, title: fields.title, queueId })}`, documents };
}

export const addSource = {
  name: "add_source",
  label: "Add a source",
  about: "Keeps a text in the vault as a source, in the folder you name, and queues it to be turned into notes.",
  description:
    "Adds a source to the vault: a text to keep as it is, such as an article, a transcript or what was said in a conversation. Use it when somebody asks to add, keep or save material. For a single claim or an answer of yours use save_note. Give the whole text as it was said or written, not your summary, unless a summary is what they want to keep. Look first with list_sources whether the vault has it. Ask for the text if you only have a link or a title, and who it is from and when, if that isn't said. Leave out what nobody knows: never make up an author, an address or a date. The vault does the rest by itself, but later: the notes are made when its queue is worked through, so never say that they are there. For how that went, read_document on the source gives queue.",
  parameters: {
    type: "object",
    properties: {
      title: { type: "string", description: "What it is called, or a short title that says what it is." },
      content: { type: "string", description: "The text to keep, in Markdown, with real line breaks." },
      type: { type: "string", enum: [...TYPES], description: "What kind of text it is. MANUAL_ENTRY when nothing else fits." },
      description: { type: "string", description: "What it is about, in one sentence of your own. It is what people see in the list of sources, so give it." },
      author: { type: "string", description: "Who wrote or said it. Not who asks you to add it." },
      url: { type: "string", description: "Its web address, starting with https://." },
      published: { type: "string", description: "The day it was published or said, like 2026-12-24. For a conversation here, the day it took place." },
      folder: {
        type: "string",
        description: "The folder in the vault's sources, by its name. One that isn't there is made. Leave it out unless they name one or it clearly belongs to one.",
      },
      process: { type: "boolean", description: "Whether it is queued to be turned into notes. That is so unless you say false." },
    },
    required: ["title", "content", "type"],
  },
  careful: false,
  plan,
  run: (todo: unknown, ctx: ChangeContext) => run(todo as SourceTodo, ctx),
};
