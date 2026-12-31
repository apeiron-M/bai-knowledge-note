/**
 * Changes to work that a bot of another app may make in the vault: scopes of
 * work, their projects, and the work breakdowns that deliver them. The same
 * changes the vault's own chat proposes and a person applies in the browser
 * (editors/knowledge-vault/lib/chat/work-changes.ts, hooks/use-work-proposal.ts),
 * here in two halves on the Switchboard:
 *
 *   plan  reads the documents, checks and rehearses the changes with the
 *         models' own reducers, and tells in lines what would be different.
 *         It writes nothing.
 *   run   does exactly that. Once a document is not as it was planned with,
 *         it does nothing.
 *
 * Who may decide about a change is the caller's to check (`touches`).
 */
import { createHash } from "node:crypto";
import { deriveDocumentId, headNewDocument, signaturePolicyOf, type DocumentModelModule, type PHDocument } from "document-model";
import { ScopeOfWork, type ScopeOfWorkState } from "document-models/scope-of-work";
import { WorkBreakdownStructure, type WorkBreakdownStructureState } from "document-models/work-breakdown-structure";
import { checkWorkProposal, driveMembers, newVaultToolMemory, type GqlSend, type VaultToolHost } from "../../editors/knowledge-vault/lib/chat/vault-tools.js";
import {
  FORM_EXAMPLE,
  RefIds,
  SCOPE_TYPE,
  WBS_TYPE,
  buildAction,
  runSteps,
  stepsByDocument,
  withoutGuidance,
  workCopy,
  type LoadedDocument,
  type ProposedChange,
  type Step,
  type WorkCopy,
  type WorkDocType,
} from "../../editors/knowledge-vault/lib/chat/work-changes.js";
import { documentFrom } from "../../editors/shared/document-query.js";
import type { AssistantContext } from "./assistant.js";
import { ENTRY_WORDS, KIND_LABELS, WORK_KINDS, formOf, inWords, readForm, type WorkKind } from "./changes-work-forms.js";
import { linesOf, type Line } from "./changes-work-lines.js";

export interface ChangeContext extends AssistantContext {
  /** A mutation on this Switchboard, in the name of the bot's owner. Rejects on any error. */
  change(subgraph: string | null, mutation: string, variables?: Record<string, unknown>): Promise<Record<string, unknown>>;
  by: { bot: string; owner: string; asker: string; decided: string };
  /** Ids are made from it: a second run can't make a second document. */
  changeId: string;
}
export interface ChangePlan {
  title: string;
  lines: Line[];
  touches: string[];
  basis: string;
  todo: WorkTodo;
}
/** What `run` needs, as plain JSON. */
export interface WorkTodo {
  /** The documents that change, each with the revisions it was planned with. */
  basis: Record<string, string>;
  titles: Record<string, string>;
  changes: ProposedChange[];
  /** Every new:<name> that becomes an id. */
  refs: string[];
  /** When it was planned. A new document's id is made from it, among other things, so it has to stay the same. */
  at: string;
  /** What the work still lacks once this is done, for the answer; missing in what was planned by an older version. */
  open?: string;
}

const MOST_LINES = 30;
const MOST_TITLE = 120;
/** An answer has 500 letters in the chat, a name in it 60, and what is still open the rest. */
const MOST_NAME = 60;
const MOST_OPEN = 400;
const MOST_TODO_LETTERS = 200_000;
/** Where scopes and breakdowns lie, in the vault's own tree. */
const FOLDER = "projects";
const MODULES: Record<WorkDocType, DocumentModelModule<any>> = { [SCOPE_TYPE]: ScopeOfWork, [WBS_TYPE]: WorkBreakdownStructure };

const isWork = (type: string | undefined): type is WorkDocType => type === SCOPE_TYPE || type === WBS_TYPE;
const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);
const reasonOf = (error: unknown) => cut((error instanceof Error ? error.message : String(error)).replace(/\s+/g, " ").trim(), 300);

/* ------------------------------------------------------------------ */
/*  Reading                                                           */
/* ------------------------------------------------------------------ */

const WORK_DOCUMENT = `query WorkDocument($id: String!) {
  document(idOrSlug: $id) {
    document { id name documentType createdAtUtcIso lastModifiedAtUtcIso state revisionsList { scope revision } }
  }
}`;
type WorkDocumentPayload = { document?: { document?: { revisionsList?: { scope: string; revision: number }[] } | null } | null };

/** The vault as it is now: nothing of it is kept from an earlier question. */
class Vault {
  /** Of every document that was read: its revisions. */
  readonly revisions = new Map<string, string>();
  readonly host: VaultToolHost;
  private readonly reads = new Map<string, ReturnType<VaultToolHost["document"]>>();

  constructor(private readonly ctx: AssistantContext) {
    const send =
      (subgraph: string | null): GqlSend =>
      async (query, variables) => ({ data: await ctx.ask(subgraph, query, variables) });
    this.host = {
      graph: send("knowledge-graph"),
      reactor: send(null),
      document: (id) => {
        let read = this.reads.get(id);
        if (!read) this.reads.set(id, (read = this.fetch(id)));
        return read;
      },
      names: () => Promise.resolve(new Map()),
      memory: newVaultToolMemory(),
      strictMembership: true,
    };
  }

  private async fetch(id: string) {
    // The reactor still answers for what was deleted, and for other drives.
    if (!(await this.members()).has(id)) return null;
    const data = await this.ctx.ask(null, WORK_DOCUMENT, { id });
    const list = (data as WorkDocumentPayload).document?.document?.revisionsList;
    if (!list) throw new Error(`the vault didn't say in which version ${id} is`);
    this.revisions.set(id, list.map(({ scope, revision }) => `${scope} ${revision}`).sort().join(", "));
    return documentFrom(id, { data });
  }

  async members() {
    return (await driveMembers(this.host, this.ctx.driveId))!;
  }

  async load(id: string): Promise<LoadedDocument | null> {
    const document = await this.host.document(id);
    if (!document) return null;
    const { global } = document.state as { global?: Record<string, unknown> };
    return { documentId: id, documentType: document.documentType ?? "", name: document.name, state: global ?? null };
  }

  /** The folder for work at the top of the vault, if there is one. */
  async folder(): Promise<string | undefined> {
    await this.members();
    const nodes = this.host.memory.members.get(this.ctx.driveId)?.nodes ?? [];
    return nodes.find((node) => node.kind === "folder" && node.name === FOLDER && !node.parentFolder)?.id;
  }
}

/** Two states are the same whatever the order of their keys, and whether something is null or absent. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, inner: unknown) => {
    if (inner === null || typeof inner !== "object" || Array.isArray(inner)) return inner;
    return Object.fromEntries(Object.entries(inner).filter(([, one]) => one !== null && one !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));
  });
}

/* ------------------------------------------------------------------ */
/*  Planning                                                          */
/* ------------------------------------------------------------------ */

/** What the vault's check said to the AI of its own chat, as a sentence for anybody. */
function plainly(problem: string, labels: readonly string[], titles: ReadonlyMap<string, string>): string {
  const at = /^(\w+)\[(\d+)\]: /.exec(problem);
  const entry = at && (at[1] === "changes" ? labels[Number(at[2])] : `${ENTRY_WORDS[at[1]] ?? at[1]} ${Number(at[2]) + 1}`);
  let text = withoutGuidance(problem)
    .replace(/ Expected \{.*$/s, "")
    .replace(/new:(.+) is already used in this proposal — give this (?:one|(.+)) its own ref\./i, (_, name: string, what = "one") => `“${name}” stands for more than one new thing. Give this ${what} a ref of its own.`)
    .replace(/(\b[A-Z][A-Z_]+) would be refused by (?:document )?.*? — (.*?)\. .*$/s, "The vault would refuse it (“$1”): $2.")
    .replace(/\b[A-Z]+(?:_[A-Z]+)+ (?=would|input|needs|is not)/g, (type) => `“${inWords(type.trim())}” `)
    .replace(/“([A-Z]+(?:_[A-Z]+)+)”/g, (_, type: string) => `“${inWords(type)}”`)
    .replace(/ Call work_operations for the list\.| from read_document| from the chat/g, "");
  for (const [id, title] of titles) text = text.replaceAll(id, `“${title}”`);
  return entry ? `${entry}: ${text}` : text;
}

/** Ids in a step that the reducers take without looking whether there is such a thing. */
async function checkLinks(changes: readonly ProposedChange[], after: ReadonlyMap<string, WorkCopy>, vault: Vault, label: (change: ProposedChange) => string): Promise<void> {
  const members = await vault.members();
  const inVault = (id: unknown, types: readonly string[]) => typeof id === "string" && (after.has(id) || types.includes(members.get(id)?.documentType ?? ""));
  const fail = (change: ProposedChange, why: string): never => {
    throw new Error(`${label(change)}: ${why}`);
  };
  for (const change of changes) {
    for (const { document, steps } of stepsByDocument(change)) {
      const state = after.get(document)?.doc.state.global as ScopeOfWorkState & WorkBreakdownStructureState;
      for (const { type, input } of steps) {
        const owner = type === "ADD_COORDINATOR" ? input.id : (input.projectOwner ?? (type === "EDIT_DELIVERABLE" || type === "ADD_DELIVERABLE" ? input.owner : undefined));
        if (owner && !state.contributors.some(({ id }) => id === owner)) fail(change, `“${owner as string}” isn't one of the people of this scope.`);
        if (type === "LINK_PROJECT_WBS" && input.wbsRef && !inVault(input.wbsRef, [WBS_TYPE])) fail(change, "The vault has no such work breakdown.");
        if (type === "ADD_PROJECT_KNOWLEDGE_REF" && !inVault(input.ref, ["bai/knowledge-note", "bai/moc"])) fail(change, "The vault has no such note or map.");
        if (type === "LINK_DELIVERABLE_GOAL" && input.goalRef && !(await goalsOf(state, after, vault)).has(input.goalRef as string)) {
          fail(change, "There is no such goal in the work breakdowns of this scope's projects.");
        }
        if (type === "SET_DELIVERABLE_BUDGET_ANCHOR_PROJECT" && input.project && !state.projects.some(({ id }) => id === input.project)) {
          fail(change, "There is no such project in this scope.");
        }
      }
    }
  }
}

/** The goals that deliver a scope's projects, by id. */
async function goalsOf(scope: ScopeOfWorkState, after: ReadonlyMap<string, WorkCopy>, vault: Vault): Promise<Map<string, string>> {
  const goals = new Map<string, string>();
  for (const { wbsRef } of scope.projects) {
    if (!wbsRef) continue;
    const state = (after.get(wbsRef)?.doc.state.global ?? (await vault.load(wbsRef))?.state) as WorkBreakdownStructureState | null | undefined;
    for (const { id, description } of state?.goals ?? []) goals.set(id, description);
  }
  return goals;
}

/**
 * What is still to do when this is done. The models store defaults in the place
 * of what nobody gave, so later it can't be told from what was meant; and a goal
 * that is done leaves the deliverable it delivers as it was.
 */
async function leftOpen(loaded: ReadonlyMap<string, LoadedDocument>, after: ReadonlyMap<string, WorkCopy>, vault: Vault): Promise<string[]> {
  const open: string[] = [];
  const stateOf = async (id: string) => after.get(id)?.doc.state.global ?? (await vault.load(id))?.state;
  for (const [id, { type, doc }] of after) {
    const was = loaded.get(id)?.state;
    if (type === SCOPE_TYPE) {
      const [now, before] = [doc.state.global as ScopeOfWorkState, was as ScopeOfWorkState | null | undefined];
      const added = <T extends { id: string }>(all: readonly T[], old: readonly T[] = []) => all.filter((one) => !old.some((other) => other.id === one.id));
      const projects = added(now.projects, before?.projects);
      for (const { title, projectOwner, abstract, wbsRef } of projects) {
        const lacks = [!projectOwner && "owner", !abstract && "description", !wbsRef && "work breakdown"].filter(Boolean);
        if (lacks.length > 0) open.push(`the project “${cut(title, MOST_NAME)}” has no ${lacks.join(", no ")}`);
      }
      if (projects.length > 0 && now.roadmaps.length === 0) open.push(`the scope “${cut(now.title, MOST_NAME)}” has no roadmap`);
      for (const { title, owner, goalRef } of added(now.deliverables, before?.deliverables)) {
        const lacks = [!owner && "owner", !goalRef && "goal that delivers it"].filter(Boolean);
        if (lacks.length > 0) open.push(`the deliverable “${cut(title, MOST_NAME)}” has no ${lacks.join(", no ")}`);
      }
      const milestones = (state?: ScopeOfWorkState | null) => state?.roadmaps.flatMap((roadmap) => roadmap.milestones) ?? [];
      for (const { title, deliveryTarget } of added(milestones(now), milestones(before))) if (!deliveryTarget) open.push(`the milestone “${cut(title, MOST_NAME)}” has no date`);
    } else {
      const now = doc.state.global as WorkBreakdownStructureState;
      const before = was as WorkBreakdownStructureState | null | undefined;
      const done = now.goals.filter(({ id: goal, status }) => status === "COMPLETED" && before?.goals.some((one) => one.id === goal && one.status !== status));
      const scope = done.length > 0 && now.sowRef ? ((await stateOf(now.sowRef)) as ScopeOfWorkState | null | undefined) : null;
      for (const { title, goalRef, status } of scope?.deliverables ?? []) {
        const goal = done.find((one) => one.id === goalRef);
        if (goal && !["DELIVERED", "CANCELED", "WONT_DO"].includes(status)) open.push(`the goal “${cut(goal.description, MOST_NAME)}” is done, but the deliverable “${cut(title, MOST_NAME)}” isn't marked as delivered`);
      }
    }
  }
  return open;
}

/** As many of them as fit, whole, and how many more there are. */
function within(points: readonly string[], most: number): string {
  let count = points.length;
  const said = () => `${points.slice(0, count).join("; ")}${count < points.length ? `; and ${points.length - count} more` : ""}.`;
  while (count > 1 && said().length > most) count -= 1;
  return said();
}

/** A title from what is really done, not from what the AI calls it. */
function titleFor(kind: WorkKind, changes: readonly ProposedChange[], documents: readonly string[]): string {
  const own = changes.filter(({ derived }) => !derived);
  if (own.length === 1 && !own[0].says.includes("new:")) return cut(own[0].says, MOST_TITLE);
  return cut(`${KIND_LABELS[kind]}: ${documents.map((title) => `“${title}”`).join(", ")}`, MOST_TITLE);
}

async function plan(kind: WorkKind, args: Record<string, unknown>, ctx: AssistantContext): Promise<ChangePlan> {
  const vault = new Vault(ctx);
  const { form, labels } = await readForm(kind, args, (id) => vault.load(id));
  const checked = await checkWorkProposal(vault.host, form, ctx.driveId);
  const loaded = new Map<string, LoadedDocument>();
  for (const id of vault.revisions.keys()) loaded.set(id, (await vault.load(id))!);
  const titleIn = (state: unknown) => (state as { title?: string } | null | undefined)?.title;
  const titles = new Map([...loaded].map(([id, { name, state }]) => [id, titleIn(state) || name || "Untitled"]));
  if (!checked.ok) {
    if (labels.length === 0 && Object.values(form).every((list) => (list as unknown[]).length === 0)) throw new Error("It says nothing that is to change.");
    throw new Error(checked.errors.slice(0, 5).map((problem) => plainly(problem, labels, titles)).join(" "));
  }
  const { changes, refs } = checked.proposal;
  const label = ({ at = "", says }: ProposedChange) => {
    const place = /^(\w+)\[(\d+)\]$/.exec(at);
    if (!place) return says;
    return place[1] === "changes" ? labels[Number(place[2])] : `${ENTRY_WORDS[place[1]]} ${Number(place[2]) + 1}`;
  };

  // The same steps again, one change at a time: what is each document before and after, and does each entry do anything?
  const after = new Map<string, WorkCopy>();
  const deleted = new Set<string>();
  const created = new Map<string, WorkDocType>();
  const effects = new Map<string, boolean>();
  for (const change of changes) {
    const entry = label(change);
    let changed = change.kind !== "operation";
    if (change.kind === "delete_document") deleted.add(change.document!);
    if (change.ref) {
      created.set(change.ref, change.documentType!);
      titles.set(change.ref, change.title ?? change.name ?? "");
      after.set(change.ref, workCopy(change.documentType!));
    }
    for (const { document, type, steps } of stepsByDocument(change)) {
      const held = loaded.get(document)?.state;
      const copy = after.get(document) ?? (held ? workCopy(type, held) : null);
      if (!copy) throw new Error(`${entry}: “${titles.get(document) ?? document}” can't be read.`);
      after.set(document, copy);
      // One breakdown for one project: a second link would leave the first breakdown pointing at it.
      if (change.kind === "create_wbs" && type === SCOPE_TYPE) {
        const project = (copy.doc.state.global as ScopeOfWorkState).projects.find(({ id }) => id === change.project);
        if (project?.wbsRef) throw new Error(`${entry}: project “${project.title}” already has a work breakdown. Put the goals into that one.`);
      }
      const was = canonical(copy.doc.state.global);
      const refused = runSteps(copy, steps);
      if (refused) throw new Error(`${entry}: ${refused.error}.`);
      changed ||= canonical(copy.doc.state.global) !== was;
    }
    effects.set(entry, changed || (effects.get(entry) ?? false));
  }
  const idle = [...effects].filter(([, changed]) => !changed).map(([entry]) => entry);
  if (idle.length > 0) throw new Error(`${idle.join(", ")}: nothing would be different. It is like that already, or what is meant isn't there.`);
  await checkLinks(changes, after, vault, label);

  const goals = new Map<string, string>();
  for (const copy of after.values()) {
    if (copy.type === SCOPE_TYPE) for (const [id, text] of await goalsOf(copy.doc.state.global as ScopeOfWorkState, after, vault)) goals.set(id, text);
  }
  const members = await vault.members();
  const titleOf = (id: string) => titles.get(id) ?? goals.get(id) ?? members.get(id)?.name ?? "something unknown";
  const documents = new Set([...after.keys(), ...deleted]);
  const lines = [...documents].flatMap((id) =>
    linesOf(
      {
        type: created.get(id) ?? (loaded.get(id)!.documentType as WorkDocType),
        title: titleOf(id),
        before: loaded.get(id)?.state ?? null,
        after: deleted.has(id) ? null : (after.get(id)!.doc.state.global as Record<string, unknown>),
      },
      titleOf,
    ),
  );
  if (created.size > 0 && !(await vault.folder())) lines.push({ label: "Where it goes", after: `At the top of the vault: it has no folder “${FOLDER}”.` });
  const hasNote = changes.some(({ steps }) => steps?.some(({ type, input }) => type === "ADD_NOTE" && !input.author));
  if (hasNote) lines.push({ label: "Author of the note", after: "Whoever asked for it, through this bot" });
  const open = await leftOpen(loaded, after, vault);
  if (open.length > 0 && lines.length < MOST_LINES) lines.push({ label: "Still open after this", after: within(open, 1_500) });
  if (lines.length > MOST_LINES) throw new Error(`That is too much to look through at once (${lines.length} points). Do it in parts.`);

  const existing = [...documents].filter((id) => !created.has(id)).sort();
  const basis = Object.fromEntries(existing.map((id) => [id, vault.revisions.get(id)!]));
  const todo: WorkTodo = { basis, titles: Object.fromEntries([...documents].map((id) => [id, titleOf(id)])), changes, refs, at: new Date().toISOString(), ...(open.length > 0 ? { open: within(open, MOST_OPEN) } : {}) };
  if (JSON.stringify(todo).length > MOST_TODO_LETTERS) throw new Error("That is too much text for one change. Do it in parts.");
  return {
    title: titleFor(kind, changes, [...documents].map(titleOf)),
    lines,
    touches: [...existing, ...(created.size > 0 ? [ctx.driveId] : [])],
    basis: JSON.stringify(basis),
    todo,
  };
}

/* ------------------------------------------------------------------ */
/*  Running                                                           */
/* ------------------------------------------------------------------ */

/** A uuid that is always the same for a change and a name in it. */
function idFrom(changeId: string, name: string): string {
  const hex = createHash("sha256").update(`${changeId}\n${name}`).digest("hex");
  // Version 8 is the one for ids that somebody makes by a rule of their own.
  return [hex.slice(0, 8), hex.slice(8, 12), `8${hex.slice(13, 16)}`, `a${hex.slice(17, 20)}`, hex.slice(20, 32)].join("-");
}

const CREATE_DEFAULTS = `query CreateDefaults($drive: String, $type: String!) {
  createDefaults(parentIdOrSlug: $drive, documentType: $type) { signaturePolicy protocolVersions }
}`;
const CREATE = `mutation CreateWork($document: JSONObject!, $drive: String) {
  createDocument(document: $document, parentIdOrSlug: $drive) { id }
}`;
const EXECUTE = `mutation ChangeWork($jobs: [ExecutionJobInput!]!) {
  executeBatch(jobs: $jobs) { jobs { job { status result error } } }
}`;
const DELETE = `mutation DeleteWork($id: String!) { deleteDocument(idOrSlug: $id) }`;
type Ran = { executeBatch: { jobs: { job: { status: string; error: string | null; result: unknown } }[] } };

/** All steps on one document as one job, so that they are stored together. */
async function execute(ctx: ChangeContext, document: string, steps: readonly Step[]): Promise<void> {
  if (steps.length === 0) return;
  // The reactor sorts by time, then by id: with one time, the ids keep the order.
  const at = new Date().toISOString();
  const base = idFrom(ctx.changeId, `steps on ${document}`).slice(0, 24);
  const actions = steps.map(({ type, input }, index) => ({ id: `${base}${index.toString(16).padStart(12, "0")}`, type, input, scope: "global", timestampUtcMs: at }));
  const data = (await ctx.change(null, EXECUTE, {
    jobs: [{ key: "work", documentIdOrSlug: document, scope: "global", branch: "main", actions, dependsOn: [] }],
  })) as Ran;
  const job = data.executeBatch.jobs.at(0)?.job;
  if (job?.status !== "READ_READY") throw new Error(job?.error ?? "the vault gave no answer");
  // A refused step doesn't fail its job: only its result tells.
  const result = (typeof job.result === "string" ? JSON.parse(job.result) : job.result) as { actions?: { kind: string; message?: string }[] } | null;
  const refused = result?.actions?.find(({ kind }) => kind !== "applied");
  if (refused) throw new Error(refused.message ?? "a step was refused");
}

/** A new, empty document under the id that this change always gives it: a second one can't be stored. */
async function headed(ctx: ChangeContext, type: WorkDocType, ref: string, name: string, at: string): Promise<PHDocument> {
  const { createDefaults } = (await ctx.ask(null, CREATE_DEFAULTS, { drive: ctx.driveId, type })) as {
    createDefaults: { signaturePolicy: Parameters<typeof headNewDocument>[2]; protocolVersions: Parameters<typeof headNewDocument>[3] };
  };
  const document = headNewDocument(MODULES[type], { name }, createDefaults.signaturePolicy, createDefaults.protocolVersions) as PHDocument;
  const { header } = document;
  header.createdAtUtcIso = header.lastModifiedAtUtcIso = at;
  header.id = idFrom(ctx.changeId, ref);
  if (signaturePolicyOf(header) === "v2-required") {
    // Here an id isn't chosen, but follows from the rest of the header.
    header.sig.nonce = header.id;
    header.id = deriveDocumentId({ documentType: type, createdAtUtcIso: at, nonce: header.sig.nonce, protocolVersions: header.protocolVersions! });
  }
  return document;
}

/** A failure that says how far it got, and which documents to look at. */
class HalfDone extends Error {
  constructor(message: string, readonly documents: { id: string; title: string }[]) {
    super(message);
  }
}

async function run(todo: WorkTodo, ctx: ChangeContext): Promise<{ text: string; documents: { id: string; title: string }[] }> {
  const vault = new Vault(ctx);
  const nothing = (why: string) => new Error(`Nothing was changed. ${why}`);

  // As it was planned? The revisions say whether anybody has changed a document since.
  const states = new Map<string, WorkCopy>();
  for (const [id, revisions] of Object.entries(todo.basis)) {
    const document = await vault.load(id);
    if (!document?.state || !isWork(document.documentType)) throw nothing(`“${todo.titles[id]}” is no longer there.`);
    if (vault.revisions.get(id) !== revisions) throw nothing(`“${todo.titles[id]}” was changed in the meantime. Ask for it again.`);
    states.set(id, workCopy(document.documentType, document.state));
  }

  // The steps for each document, with ids in the place of names, and what comes of them.
  const ids = new RefIds((ref) => idFrom(ctx.changeId, ref), new Set(todo.refs));
  const created: { id: string; title: string; document: PHDocument }[] = [];
  const deletions: string[] = [];
  const work = new Map<string, Step[]>();
  for (const change of todo.changes) {
    if (change.ref) {
      const title = change.title ?? change.name ?? "Untitled";
      const document = await headed(ctx, change.documentType!, change.ref, title, todo.at);
      const { id } = document.header;
      ids.set(change.ref, id);
      created.push({ id, title, document });
      states.set(id, workCopy(change.documentType!));
    }
    if (change.kind === "delete_document") deletions.push(change.document!);
    for (const { document, type, steps } of stepsByDocument(change)) {
      const id = ids.of(document);
      const real = steps.map((step) => {
        const input = ids.resolve(step.input) as Record<string, unknown>;
        if (step.type === "ADD_NOTE") {
          input.timestamp ??= new Date().toISOString();
          input.author ??= `${ctx.by.asker}, through ${ctx.by.bot}`;
        }
        return { type: step.type, input: buildAction(type, step.type, input).input as Record<string, unknown> };
      });
      const refused = runSteps(states.get(id)!, real);
      if (refused) throw nothing(`The vault would refuse “${inWords(refused.type)}”: ${refused.error}.`);
      work.set(id, [...(work.get(id) ?? []), ...real]);
    }
  }
  const members = await vault.members();
  if (created.some(({ id }) => members.has(id))) throw new Error("This was already done, or at least begun: its new documents are there. It isn't done twice.");
  const folder = created.length > 0 ? await vault.folder() : undefined;
  const titleOf = (id: string) => created.find((one) => one.id === id)?.title ?? todo.titles[id] ?? "Untitled";
  const newIds = new Set(created.map(({ id }) => id));
  const existing = [...work.keys()].filter((id) => !newIds.has(id));

  // First what is new, whole and in its place, while nothing points at it yet: if that fails, it is taken away again.
  try {
    for (const { document } of created) await ctx.change(null, CREATE, { document, drive: ctx.driveId });
    if (folder) {
      const moves = created.map(({ id }) => ({ type: "MOVE_NODE", input: { srcFolder: id, targetParentFolder: folder } }));
      await execute(ctx, ctx.driveId, moves);
    }
    for (const { id } of created) await execute(ctx, id, work.get(id) ?? []);
  } catch (error) {
    for (const { id } of [...created].reverse()) await ctx.change(null, DELETE, { id }).catch(() => undefined);
    const left = await new Vault(ctx).members().then((now) => created.filter(({ id }) => now.has(id)), () => null);
    const why = `The vault said: ${reasonOf(error)}`;
    if (left === null) throw new Error(`It failed at the start, and the vault can't be read now: something new may lie there half finished. ${why}`);
    if (left.length === 0) throw nothing(why);
    const half = left.map(({ id, title }) => ({ id, title }));
    throw new HalfDone(`It failed at the start. Nothing that was there before is changed, but this new document is unfinished: ${half.map(({ title }) => `“${title}”`).join(", ")}. ${why}`, half);
  }

  // Then what is there, one document after the other, and at the very end what is deleted.
  const steps: { id: string; says: string; go: () => Promise<unknown> }[] = [
    ...existing.map((id) => ({ id, says: `the changes in “${cut(titleOf(id), MOST_NAME)}”`, go: () => execute(ctx, id, work.get(id)!) })),
    ...deletions.map((id) => ({ id, says: `deleting “${cut(titleOf(id), MOST_NAME)}”`, go: () => ctx.change(null, DELETE, { id }) })),
  ];
  const documents = () => [...created.map(({ id }) => id), ...existing.filter((id) => !deletions.includes(id))].map((id) => ({ id, title: titleOf(id) }));
  for (const { go } of steps) {
    try {
      await go();
    } catch (error) {
      const why = `The vault said: ${reasonOf(error)}`;
      // What failed may still have been stored: the vault knows.
      const there = await lookAgain(ctx, states, deletions, todo.basis).catch(() => null);
      if (!there) throw new HalfDone(`It stopped in the middle, and the vault can't be read now, so look at it yourself. ${why}`, documents());
      const told = (state: Found) => steps.filter(({ id }) => there.get(id) === state).map(({ says }) => says);
      const done = [...created.map(({ title }) => `“${cut(title, MOST_NAME)}” is new`), ...told("RIGHT")];
      const [missing, unclear] = [told("AS_BEFORE"), told("OTHER")];
      if (missing.length + unclear.length === 0) break;
      if (done.length + unclear.length === 0) throw nothing(why);
      const parts = [["Done", done], ["Not done", missing], ["Done only in part, or changed by somebody else", unclear]] as const;
      const said = parts.flatMap(([label, what]) => (what.length > 0 ? [`${label}: ${what.join("; ")}.`] : []));
      throw new HalfDone(`Only a part was done. ${said.join(" ")} ${why}`, documents());
    }
  }

  const open = todo.open ? ` Still open: ${todo.open}` : "";
  const there = await lookAgain(ctx, states, deletions, todo.basis).catch(() => null);
  if (!there) return { text: "The vault took all of it, but it couldn't be read again to check.", documents: documents() };
  const other = [...states.keys(), ...deletions].filter((id) => there.get(id) !== "RIGHT");
  if (other.length === 0) return { text: `Done. Read again from the vault: all of it is there as shown.${open}`, documents: documents() };
  return {
    text: `The vault took it, but read again this isn't as it was shown: ${[...new Set(other)].map((id) => `“${cut(titleOf(id), MOST_NAME)}”`).join(", ")}. Somebody may have changed it at the same time.`,
    documents: documents(),
  };
}

type Found = "RIGHT" | "AS_BEFORE" | "OTHER";
/** How each document is now: as it was meant to be (with this content, or gone), as before, or neither. */
async function lookAgain(ctx: ChangeContext, meant: ReadonlyMap<string, WorkCopy>, deletions: readonly string[], basis: WorkTodo["basis"]): Promise<Map<string, Found>> {
  const vault = new Vault(ctx);
  const found = new Map<string, Found>();
  for (const id of new Set([...meant.keys(), ...deletions])) {
    const now = await vault.load(id);
    const isRight = deletions.includes(id) ? !now : canonical(now?.state) === canonical(meant.get(id)!.doc.state.global);
    found.set(id, isRight ? "RIGHT" : now && vault.revisions.get(id) === basis[id] ? "AS_BEFORE" : "OTHER");
  }
  return found;
}

/* ------------------------------------------------------------------ */
/*  The offer                                                         */
/* ------------------------------------------------------------------ */

const FIRST_LOOK = "Look first what is there: list_projects gives the scopes and projects, read_document on a scope or a work breakdown the ids in it. Never invent an id, and leave out what you don't know instead of filling in a placeholder. If it comes back with a problem, put right exactly that.";

const OFFERS: Record<WorkKind, { about: string; careful: boolean; description: string }> = {
  plan_work: {
    about: "Adds projects, goals, deliverables, milestones, and whole scopes of work. What is there stays as it is.",
    careful: false,
    description: `Add new work to the vault. A scope of work holds projects, the deliverables they pay for, and roadmaps with milestones; a work breakdown is the tree of goals that delivers one project. Fill in only the lists that you need. ${FIRST_LOOK} Ask first if you don't know what the work is about or what to call it. A new scope only if none fits: there is one for each team or programme. Give a new thing a ref new:<name> and use it wherever its id goes. A new project is whole with a code, an owner, an abstract, its work breakdown, its goals, deliverables with a code, an owner and the goal that delivers each (mostly one for each goal at the top), and a roadmap whose milestones have dates and deliverables. Owners, dates, budget type and currency come from people: ask for them in one go, and leave out what they don't know. What you leave out of a project is stored as CAPEX and USD. The answer says what is still open: tell them. Fixed budgets are another kind of change, for once the project is there. Example: ${JSON.stringify({ ...FORM_EXAMPLE, summary: undefined })}`,
  },
  update_work: {
    about: "Changes status, progress, dates, owners, titles and descriptions of work that is there, and adds notes to goals.",
    careful: false,
    description: `Change work that is in the vault: the status of goals, projects and deliverables, progress, dates, owners, texts; a note on a goal. In each list name the thing and give only what changes. Nothing else changes along with it: when a goal is done, the deliverable whose goal it is stays as it was, and a project's status too, so propose those in the same change if they are done as well. Say that something is done, and its outcome, only if a person said so. ${FIRST_LOOK} Example: {"goals":[{"wbs":"<documentId>","goal":"Provision servers","status":"COMPLETED","outcome":"Two servers run"}]}`,
  },
  change_budgets: {
    about: "Changes budgets, currencies, what was spent, and what deliverables cost.",
    careful: true,
    description: `Change the money side of work in the vault: a project's budget, currency, spending and limit; quantity, price and margin of a deliverable, and which project pays for it. Only when somebody asks for it, with amounts and a currency that they gave: ask for what is missing, never work out or convert an amount. spent is the total so far, not what is added. ${FIRST_LOOK}`,
  },
  remove_work: {
    about: "Removes goals, deliverables, milestones, projects or people, or deletes a whole scope of work or work breakdown.",
    careful: true,
    description: `Remove work from the vault. Only what somebody clearly asked to have removed; work that is given up mostly gets the status CANCELED or WONT_DO instead (update_work). What lies in it goes along. ${FIRST_LOOK}`,
  },
};

export const workChanges = WORK_KINDS.map((kind) => ({
  name: kind,
  label: KIND_LABELS[kind],
  ...OFFERS[kind],
  parameters: formOf(kind),
  plan: (args: Record<string, unknown>, ctx: AssistantContext) => plan(kind, args, ctx),
  run: (todo: unknown, ctx: ChangeContext) => run(todo as WorkTodo, ctx),
}));
