/**
 * "Save a note", for a bot: the vault chat's own "Save as note"
 * (editors/knowledge-vault/lib/chat/save-answer.ts), planned first and run
 * once somebody lets it happen (changes-write.ts). It stays a draft: nobody
 * approves what a bot wrote but a person, in the vault.
 */
import { KnowledgeNoteV2 } from "../../document-models/knowledge-note/family.js";
import {
  draftProblems,
  linkAction,
  linkTypeTo,
  NOTE_KIND_LABEL,
  NOTE_KINDS,
  noteActions,
  noteSlug,
  parseTopics,
  referenceTitle,
  type AnswerDraft,
  type LinkType,
} from "../../editors/knowledge-vault/lib/chat/save-answer.js";
import { checkArticulation } from "../http/lib/articulation.js";
import { lintActions } from "../http/lib/lint/index.js";
import { VAULT_FOLDERS } from "../http/lib/vault-folders.js";
import type { AssistantAnswer, AssistantContext } from "./assistant.js";
import {
  addDocument,
  apply,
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

const TYPE = "bai/knowledge-note";
const MOST_LINKS = 10;
/** What the vault's own chat says of a link: whether it had read the document, or only knew its title. */
const CONFIDENCES = ["grounded", "speculative"];

export interface NoteTodo {
  note: Pick<AnswerDraft, "title" | "description" | "kind" | "content" | "topics">;
  links: { documentId: string; linkType: LinkType; reason: string; confidence?: string }[];
  map: { id: string; title: string } | null;
  folderId: string;
  plannedAt: string;
}

const LINKED = `query Linked($id: String!) {
  document(idOrSlug: $id) { document { name state revisionsList { scope revision } } }
}`;

/** A document the note is linked to: what it is called now, and which state of it that is. */
async function linked(ctx: AssistantContext, nodes: DriveNode[], id: string) {
  const type = nodes.find((node) => node.id === id)?.documentType;
  if (!type) throw new Error("One of the documents to link isn't in this vault. Look it up again.");
  const read = (await ctx.ask(null, LINKED, { id })) as {
    document: {
      document: {
        name: string;
        state: { global?: { title?: string | null } };
        revisionsList: { scope: string; revision: number }[];
      };
    };
  };
  const { name, state, revisionsList } = read.document.document;
  const title = state.global?.title?.trim() || name;
  // Links to it are counted in another scope: they don't change what it says.
  return { type, title, basis: [id, title, revisionsList.find((r) => r.scope === "global")?.revision ?? 0] };
}

const list = (value: unknown): string[] => (Array.isArray(value) ? value.map((one) => textOf(one) ?? "") : []);

async function plan(args: Record<string, unknown>, ctx: PlanContext): Promise<ChangePlan<NoteTodo>> {
  const nodes = await vaultNodes(ctx);
  const folderId = folderAt(nodes, VAULT_FOLDERS[TYPE]);
  const kind = NOTE_KINDS.find((one) => one === (textOf(args.kind) ?? "CONCEPT"));
  if (!kind) throw new Error(`The vault has no notes of the kind “${shorten(textOf(args.kind) ?? "", 40)}”.`);
  const title = (textOf(args.claim) ?? "").replace(/\s+/g, " ").replace(/\.$/, "");
  const description = (textOf(args.description) ?? "").replace(/\s+/g, " ");
  const problem = draftProblems({ title, description }).at(0);
  if (problem) throw new Error(problem.message);
  if (title.length > 300) throw new Error("The claim is too long. Keep it to one sentence under 300 letters.");
  let content = textOf(args.content);
  if (!content) throw new Error("The note has no text. Say what the claim rests on.");

  const ids = list(args.rests_on);
  const reasons = list(args.because);
  const confidences = list(args.confidence);
  if (ids.length > MOST_LINKS) throw new Error(`Link at most ${MOST_LINKS} documents: those the claim really rests on.`);
  if (new Set(ids).size < ids.length) throw new Error("The same document is linked twice.");
  if (reasons.some((reason) => reason.length > 500)) throw new Error("A reason is too long. Keep each under 500 letters.");
  if (ids.length !== reasons.length) throw new Error("Every linked document needs its own reason, in the same order.");
  if (ids.length !== confidences.length || confidences.some((one) => !CONFIDENCES.includes(one))) {
    throw new Error(`Say for every linked document, in the same order, whether the link is ${CONFIDENCES.join(" or ")}.`);
  }
  const targets: Awaited<ReturnType<typeof linked>>[] = [];
  const links: NoteTodo["links"] = [];
  for (const [i, id] of ids.entries()) {
    const target = await linked(ctx, nodes, id);
    const linkType = linkTypeTo(target.type);
    if (!linkType) throw new Error(`A note can only rest on notes and sources, and “${shorten(target.title, 100)}” is neither.`);
    if (checkArticulation({ type: linkType, reason: reasons[i] })) {
      throw new Error(`Say in a whole sentence why the note rests on “${shorten(target.title, 100)}”.`);
    }
    content = content.replaceAll(`[[${id}]]`, `[[${referenceTitle(target.title)}]]`);
    links.push({ documentId: id, linkType, reason: reasons[i], confidence: confidences[i] });
    targets.push(target);
  }
  if (/\[\[d\d+\]\]/.test(content)) {
    throw new Error("The text has a mark like [[d1]], which says nothing in the vault. Name the document instead.");
  }

  const mapId = textOf(args.map);
  const map = mapId ? await linked(ctx, nodes, mapId) : null;
  if (map && map.type !== "bai/moc") throw new Error(`“${shorten(map.title, 100)}” is not a map of the vault.`);

  const note = { title, description, kind, content, topics: parseTopics(list(args.topics).join("\n")) };
  if (note.topics.length > 10 || note.topics.some((topic) => topic.length > 60)) throw new Error("Give a few short topics, not more than ten.");
  const plannedAt = new Date(ctx.now).toISOString();
  const wrong = lintActions(TYPE, undefined, noteActions(note, { author: "a bot", sessionId: null, at: plannedAt }, () => idFor("", "topic"))).at(0);
  if (wrong) {
    throw new Error(
      wrong.rule === "LITERAL_ESCAPE"
        ? "The text has \\n or \\t written out where a new line or a tab should be. Send it with real ones."
        : `The vault doesn't take this ${wrong.path.slice(wrong.path.lastIndexOf(".") + 1)}.`,
    );
  }
  const todo: NoteTodo = { note, links, map: mapId && map ? { id: mapId, title: map.title } : null, folderId, plannedAt };
  fits(todo);
  const isDouble = nodes.some((node) => node.documentType === TYPE && node.name === noteSlug(title));

  return {
    title: `Save the note “${shorten(title, 90)}”`,
    lines: cardLines(
      [
        { label: "Claim", after: title },
        { label: "Already there", after: isDouble ? "The vault has a note with this claim. This adds another one." : null },
        { label: "Description", after: description },
        { label: "Kind", after: NOTE_KIND_LABEL[kind] },
        { label: "Topics", after: note.topics.join(", ") },
        ...(links.length
          ? links.map(({ reason }, i) => ({ label: "Rests on", after: `${targets[i].title}: ${reason}${confidences[i] === "speculative" ? " (not read for this)" : ""}` }))
          : [{ label: "Rests on", after: "Nothing in the vault" }]),
        { label: "Map", after: map ? map.title : "In none yet" },
        { label: "Status", after: "Draft, until people submit it for review and approve it in the vault" },
      ],
      content,
    ),
    touches: [ctx.driveId, ...(mapId ? [mapId] : [])],
    basis: JSON.stringify([folderId, targets.map((target) => target.basis), map?.basis ?? null, isDouble]),
    todo,
  };
}

async function run({ note, links, map, folderId, plannedAt }: NoteTodo, ctx: ChangeContext): Promise<AssistantAnswer> {
  const id = await addDocument(ctx, {
    kind: "note",
    title: note.title,
    draft: KnowledgeNoteV2.utils.createDocument(),
    name: noteSlug(note.title),
    at: plannedAt,
    folderId,
    writes: (id) => [
      noteActions(
        note,
        { author: madeBy(ctx.by), sessionId: `bot-change:${ctx.changeId}`, at: new Date(ctx.now).toISOString() },
        (topic) => idFor(ctx.changeId, `topic ${topic}`),
      ),
      ...(links.length
        ? [links.map(({ documentId, linkType, reason, confidence }) => linkAction(id, documentId, linkType, { reason, ...(confidence ? { confidence } : {}) }))]
        : []),
    ],
  });
  const documents = [{ id, title: note.title }];
  // The end says what is still to do, and an answer has 500 letters.
  const saved = `The note “${shorten(note.title, 80)}” is in the vault as a draft`;
  const left = `People still have to submit it for review and approve it there.${links.length < 2 ? " It has fewer than two links, so it is hardly tied to the rest of the vault: somebody should link it there." : ""}`;
  if (!map) return { text: `${saved}. ${left} It is in no map yet, so nobody finds it by browsing: somebody has to put it into one there.`, documents };
  try {
    await apply(ctx, map.id, [linkAction(map.id, id, "CORE_IDEA")]);
  } catch {
    return { text: `${saved}, but it could not be put into the map “${shorten(map.title, 40)}”: somebody has to do that there. ${left}`, documents };
  }
  return { text: `${saved}, in the map “${shorten(map.title, 40)}”. ${left}`, documents };
}

export const saveNote = {
  name: "save_note",
  label: "Save a note",
  about: "Saves a claim or an answer as a draft note, linked to what it rests on. Somebody approves it in the vault.",
  description:
    "Saves one claim, such as the point of an answer you gave, as a note in the vault. It stays a draft until people submit it for review and approve it in the vault; you can't do that, nor change it, link it or put it into a map afterwards. So have it whole before you propose it: at least two links and a map (topic_maps) wherever they truly fit, none made up. Use it when somebody asks to save or remember a finding; for a text to keep as it is use add_source. A note makes one claim, in a sentence that can be right or wrong. Look first with search_vault whether the vault says it already; if a note disagrees, say so to the person. Link every note and source that it rests on, each with its reason.",
  parameters: {
    type: "object",
    properties: {
      claim: { type: "string", description: "The one claim, as a sentence. It is the note's title." },
      description: { type: "string", description: "One sentence that adds to the claim, in at most 200 letters: why it holds, for whom or until when. Not the claim again, and not what is unknown." },
      content: {
        type: "string",
        description: "The note itself, in Markdown with real line breaks: what the claim says and why it holds. Name documents by their titles, without marks like [[d1]].",
      },
      kind: { type: "string", enum: [...NOTE_KINDS], description: "What kind of note it is: DECISION for what was decided, PROCEDURE or WORKFLOW for how something is done, OBSERVATION for what was seen, REFERENCE for facts to look up, CONCEPT when nothing else fits." },
      topics: { type: "array", items: { type: "string" }, description: "One to four topics, spelled as list_topics has them." },
      rests_on: { type: "array", items: { type: "string" }, description: "The ids of the notes and sources that it rests on, from your results. Search finds no sources: look for the text it comes from, such as a conversation somebody kept earlier, with list_sources." },
      because: {
        type: "array",
        items: { type: "string" },
        description: "For each of them, in the same order: why the note rests on it, in a whole sentence.",
      },
      confidence: {
        type: "array",
        items: { type: "string", enum: CONFIDENCES },
        description: "For each of them, in the same order: grounded if you read it and it says so, speculative if you only know its title.",
      },
      map: { type: "string", description: "The id of the map of content it belongs to, from topic_maps, the most specific one that clearly fits. Without it the note is in none." },
    },
    required: ["claim", "description", "content", "kind", "topics", "rests_on", "because", "confidence"],
  },
  careful: false,
  plan,
  run: (todo: unknown, ctx: ChangeContext) => run(todo as NoteTodo, ctx),
};
