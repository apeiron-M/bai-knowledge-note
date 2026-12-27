/**
 * The forms a bot of another app fills in to change work, and what they mean
 * in the models' own operations. One form for each kind of change that people
 * switch on or off (changes-work.ts): planning, updating, budgets, removing.
 *
 * Planning has the lists of the vault's own chat (propose_work_changes). In
 * the other three an entry names what is there by its id, its code or its
 * title, and gives only what changes: an AI that isn't in the vault knows
 * neither the operations nor which of them belong together, such as the two
 * links between a project and its work breakdown.
 */
import type { ScopeOfWorkState } from "document-models/scope-of-work";
import type { WorkBreakdownStructureState } from "document-models/work-breakdown-structure";
import { WORK_TOOLS } from "../../editors/knowledge-vault/lib/chat/vault-tools.js";
import {
  SCOPE_TYPE,
  WBS_TYPE,
  inputOf,
  inputSignature,
  operationHelp,
  targetDate,
  type LoadedDocument,
  type WorkDocType,
} from "../../editors/knowledge-vault/lib/chat/work-changes.js";

export const WORK_KINDS = ["plan_work", "update_work", "change_budgets", "remove_work"] as const;
export type WorkKind = (typeof WORK_KINDS)[number];

/** What people call the kinds: the switches in a bot's settings. */
export const KIND_LABELS: Record<WorkKind, string> = {
  plan_work: "Plan new work",
  update_work: "Update work",
  change_budgets: "Change budgets",
  remove_work: "Remove work",
};

const MONEY = ["budget", "budgetType", "currency"];

const isNew = (id: unknown) => typeof id === "string" && id.startsWith("new:");

/** Which kinds of change an operation belongs to; an unknown one to none. */
export function kindsOf(type: string, input: Record<string, unknown>): readonly WorkKind[] {
  switch (type) {
    case "UPDATE_PROJECT": {
      const money = Object.keys(input).filter((key) => MONEY.includes(key));
      if (money.length === 0) return isNew(input.id) ? ["plan_work", "update_work"] : ["update_work"];
      return money.length === Object.keys(input).filter((key) => key !== "id").length ? ["change_budgets"] : [];
    }
    // Who pays for a deliverable is a question of budgets, when it is due is not.
    case "ADD_DELIVERABLE_IN_SET":
      return [input.projectId ? "change_budgets" : "update_work"];
    case "REMOVE_DELIVERABLE_IN_SET":
      return input.projectId ? ["change_budgets", "remove_work"] : ["update_work"];
    case "SET_PROJECT_MARGIN":
    case "SET_PROJECT_TOTAL_BUDGET":
    case "SET_PROJECT_EXPENDITURE":
    case "SET_DELIVERABLE_BUDGET_ANCHOR_PROJECT":
      return ["change_budgets"];
    case "ADD_AGENT":
      return ["plan_work", "update_work"];
    case "ADD_PROJECT":
    case "ADD_PROJECT_DELIVERABLE":
    case "ADD_DELIVERABLE":
    case "ADD_KEY_RESULT":
    case "ADD_ROADMAP":
    case "ADD_MILESTONE":
    case "ADD_MILESTONE_DELIVERABLE":
    case "CREATE_GOAL":
      return ["plan_work"];
    // What a new deliverable or project says of itself is part of planning it.
    case "LINK_DELIVERABLE_GOAL":
      return isNew(input.deliverableId) ? ["plan_work", "update_work"] : ["update_work"];
    // These take a link away and lose nothing.
    case "REMOVE_COORDINATOR":
    case "REMOVE_DEPENDENCIES":
    case "REMOVE_PROJECT_KNOWLEDGE_REF":
      return ["update_work"];
    default:
      return /^(REMOVE|DELETE)_/.test(type) ? ["remove_work"] : ["update_work"];
  }
}

/** The operations each form takes as they are, because it has no fields for them. */
export const OTHER_OPERATIONS: Partial<Record<WorkKind, readonly (readonly [WorkDocType, string])[]>> = {
  plan_work: [
    [SCOPE_TYPE, "ADD_KEY_RESULT"],
    [SCOPE_TYPE, "ADD_DELIVERABLE"],
    [SCOPE_TYPE, "ADD_MILESTONE_DELIVERABLE"],
    [SCOPE_TYPE, "ADD_AGENT"],
  ],
  update_work: [
    [SCOPE_TYPE, "LINK_DELIVERABLE_GOAL"],
    [SCOPE_TYPE, "ADD_DELIVERABLE_IN_SET"],
    [SCOPE_TYPE, "REMOVE_DELIVERABLE_IN_SET"],
    [SCOPE_TYPE, "EDIT_DELIVERABLES_SET"],
    [SCOPE_TYPE, "EDIT_KEY_RESULT"],
    [SCOPE_TYPE, "EDIT_ROADMAP"],
    [SCOPE_TYPE, "EDIT_AGENT"],
    [SCOPE_TYPE, "REMOVE_COORDINATOR"],
    [SCOPE_TYPE, "ADD_PROJECT_KNOWLEDGE_REF"],
    [SCOPE_TYPE, "REMOVE_PROJECT_KNOWLEDGE_REF"],
    [SCOPE_TYPE, "SET_PROJECT_REFERENCES"],
    [WBS_TYPE, "REORDER"],
    [WBS_TYPE, "ADD_DEPENDENCIES"],
    [WBS_TYPE, "REMOVE_DEPENDENCIES"],
    [WBS_TYPE, "SET_REFERENCES"],
  ],
  remove_work: [
    [WBS_TYPE, "REMOVE_NOTE"],
    [SCOPE_TYPE, "REMOVE_KEY_RESULT"],
    [SCOPE_TYPE, "REMOVE_PROJECT_DELIVERABLE"],
    [SCOPE_TYPE, "REMOVE_MILESTONE_DELIVERABLE"],
  ],
};

/* ------------------------------------------------------------------ */
/*  The forms, as an AI reads them                                    */
/* ------------------------------------------------------------------ */

type Schema = Record<string, unknown>;
type Lists = Record<string, Schema>;

const text = (description: string, values?: readonly string[]): Schema => ({
  type: "string",
  description,
  ...(values ? { enum: [...values] } : {}),
});
const number = (description: string): Schema => ({ type: "number", description });
const listOf = (description: string, properties: Lists, required: readonly string[]): Schema => ({
  type: "array",
  description,
  items: { type: "object", properties, required: [...required] },
});
/** What a field may hold, from the model's own validator. */
const valuesOf = (docType: WorkDocType, type: string, field: string): string[] =>
  (new RegExp(`\\b${field}!?: (\\w+(?:\\|\\w+)+)`).exec(inputSignature(docType, type))?.[1] ?? "").split("|");

const SCOPE = text("The documentId of the scope that holds it.");
const WBS = text("The documentId of the work breakdown that holds it.");
const PROJECT = text("The project: its id in the scope, its code or its title.");
const DELIVERABLE = text("The deliverable: its id in the scope, its code or its title.");
const GOAL = text("The goal: its id in the breakdown, or all of its text.");
const MILESTONE = text("The milestone: its id in the scope, its code or its title.");

/** The lists of the vault's own chat that make something new. */
function planningLists(): Lists {
  const form = WORK_TOOLS.find((tool) => tool.function.name === "propose_work_changes")!.function.parameters as { properties: Lists };
  const { scopes, projects, breakdowns, goals, deliverables, roadmaps, milestones } = form.properties;
  const { items } = projects as { items: { properties: Lists } };
  const { budget: _money, ...properties } = items.properties;
  const ofDeliverable = (deliverables as { items: { properties: Lists } }).items;
  return {
    scopes,
    projects: { ...projects, items: { ...items, properties: { ...properties, abstract: text("What the project delivers and why, in a few sentences.") } } },
    breakdowns,
    goals,
    deliverables: {
      ...deliverables,
      items: { ...ofDeliverable, properties: { ...ofDeliverable.properties, goal: text("The goal that delivers it, in the project's work breakdown: its id, or its new:<name> from goals.") } },
    },
    roadmaps,
    milestones,
  };
}

function otherOperations(kind: WorkKind): Lists {
  const own = OTHER_OPERATIONS[kind];
  if (!own) return {};
  const catalog = own.map(([docType, type]) => operationHelp(docType, type)).join("\n");
  return {
    operations: listOf(`Only for what has no field above. One of these each, "!" means needed:\n${catalog}`, {
      document: text("The documentId of the scope or work breakdown."),
      type: text("The operation.", own.map(([, type]) => type)),
      input: text('Its input as JSON, e.g. {"id":"d1"}. Name a new thing new:<name>.'),
    }, ["document", "type", "input"]),
  };
}

const LISTS: Record<WorkKind, () => Lists> = {
  plan_work: planningLists,
  update_work: () => ({
    goals: listOf("Goals in work breakdowns. Give only what changes.", {
      wbs: WBS,
      goal: GOAL,
      status: text("BLOCKED needs blockReason; with COMPLETED give the outcome.", valuesOf(WBS_TYPE, "SET_GOAL_STATUS", "status")),
      blockReason: text("Why it can't go on."),
      outcome: text("What came out of it."),
      assignee: text("Who works on it, by name. Empty: nobody."),
      description: text("Its new text."),
      note: text("A note to add to it."),
    }, ["wbs", "goal"]),
    deliverables: listOf("Deliverables. Give only what changes.", {
      scope: SCOPE,
      deliverable: DELIVERABLE,
      status: text("Its status.", valuesOf(SCOPE_TYPE, "EDIT_DELIVERABLE", "status")),
      percent: number("How much is done, 0 to 100. Sets the status too: 100 is DELIVERED, less is IN_PROGRESS."),
      title: text("Its new title."),
      code: text("Its new code."),
      description: text("Its new description."),
      owner: text("Who owns it, by name."),
    }, ["scope", "deliverable"]),
    projects: listOf("Projects. Give only what changes. Budgets are another kind of change.", {
      scope: SCOPE,
      project: PROJECT,
      status: text("Its status.", valuesOf(SCOPE_TYPE, "EDIT_DELIVERABLES_SET", "status")),
      title: text("Its new title."),
      code: text("Its new code."),
      abstract: text("What it is about."),
      owner: text("Who owns it, by name."),
    }, ["scope", "project"]),
    milestones: listOf("Milestones. Give only what changes.", {
      scope: SCOPE,
      milestone: MILESTONE,
      target: text("Its new date, YYYY-MM-DD."),
      title: text("Its new title."),
      code: text("Its new code."),
      description: text("Its new description."),
      coordinator: text("Somebody who coordinates it too, by name."),
    }, ["scope", "milestone"]),
    scopes: listOf("Scopes of work themselves. Give only what changes.", {
      scope: text("Its documentId."),
      status: text("Its status.", valuesOf(SCOPE_TYPE, "EDIT_SCOPE_OF_WORK", "status")),
      title: text("Its new title."),
      description: text("Its new description."),
    }, ["scope"]),
    breakdowns: listOf("Work breakdowns themselves: who owns one, and which project it delivers.", {
      wbs: text("Its documentId."),
      owner: text("Who owns the work, by name. Empty: nobody."),
      scope: text("To link it to a project: the documentId of the project's scope."),
      project: PROJECT,
      unlink: { type: "boolean", description: "true: it delivers no project any more." },
    }, ["wbs"]),
  }),
  change_budgets: () => ({
    projects: listOf("Projects. Give only what changes.", {
      scope: SCOPE,
      project: PROJECT,
      budget: number("A fixed budget."),
      fromQuotes: { type: "boolean", description: "true: no fixed budget, but the sum of what its deliverables cost." },
      budgetType: text("The kind of budget.", valuesOf(SCOPE_TYPE, "UPDATE_PROJECT", "budgetType")),
      currency: text("Its currency. Amounts are not converted.", valuesOf(SCOPE_TYPE, "UPDATE_PROJECT", "currency")),
      spent: number("What was spent so far, in all."),
      spendingLimit: number("The most that may be spent."),
      margin: number("A margin in percent for all deliverables that it pays for."),
    }, ["scope", "project"]),
    deliverables: listOf("What deliverables cost: quantity times unitCost, plus the margin. Give only what changes.", {
      scope: SCOPE,
      deliverable: DELIVERABLE,
      quantity: number("How many units."),
      unit: text("What is counted.", valuesOf(SCOPE_TYPE, "SET_DELIVERABLE_BUDGET_ANCHOR_PROJECT", "unit")),
      unitCost: number("The cost of one unit."),
      margin: number("In percent."),
      paidBy: text("The project that pays for it from now on: its id, code or title."),
    }, ["scope", "deliverable"]),
  }),
  remove_work: () => ({
    goals: listOf("Goals, with all goals under them.", { wbs: WBS, goal: GOAL }, ["wbs", "goal"]),
    deliverables: listOf("Deliverables.", { scope: SCOPE, deliverable: DELIVERABLE }, ["scope", "deliverable"]),
    projects: listOf("Projects, with all deliverables that they pay for.", { scope: SCOPE, project: PROJECT }, ["scope", "project"]),
    milestones: listOf("Milestones, with all deliverables in them.", { scope: SCOPE, milestone: MILESTONE }, ["scope", "milestone"]),
    roadmaps: listOf("Roadmaps, with their milestones and all deliverables in those.", { scope: SCOPE, roadmap: text("The roadmap: its id or its title.") }, ["scope", "roadmap"]),
    people: listOf("People of a scope. What they own is then owned by nobody.", { scope: SCOPE, person: text("Their name or id.") }, ["scope", "person"]),
    documents: listOf("Whole scopes of work or work breakdowns, with all that is in them.", { document: text("Its documentId.") }, ["document"]),
  }),
};

export function formOf(kind: WorkKind): Schema {
  return { type: "object", properties: { ...LISTS[kind](), ...otherOperations(kind) }, required: [] };
}

/* ------------------------------------------------------------------ */
/*  From a form to operations                                         */
/* ------------------------------------------------------------------ */

type Entry = Record<string, unknown>;
type Operation = { kind: "operation"; document: string; type: string; input: Entry };
type Scope = { id: string; title: string; state: ScopeOfWorkState };
type Breakdown = { id: string; title: string; state: WorkBreakdownStructureState };

/** What the vault's own check takes, and which entry each of the changes is from. */
export interface ReadForm {
  form: Record<string, unknown>;
  /** For `form.changes`, one by one: "Goal 2". */
  labels: string[];
}
/** What an entry of a list is called when something is wrong with it. */
export const ENTRY_WORDS: Record<string, string> = {
  scopes: "Scope",
  projects: "Project",
  breakdowns: "Work breakdown",
  goals: "Goal",
  deliverables: "Deliverable",
  roadmaps: "Roadmap",
  milestones: "Milestone",
  people: "Person",
  documents: "Document",
  deletions: "Document",
  operations: "Operation",
};

const isObject = (value: unknown): value is Entry => value !== null && typeof value === "object" && !Array.isArray(value);
const said = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value.trim() : undefined);
const defined = (fields: Entry): Entry => Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
/** An operation in small words, for a sentence. */
export const inWords = (type: string) => type.toLowerCase().replace(/_/g, " ");

/** The one thing of a list that is meant, by its id or by what people call it. */
function find<T extends { id: string }>(things: readonly T[], meant: unknown, words: (thing: T) => readonly string[], what: string, where: string): T {
  const word = said(meant);
  if (!word) throw new Error(`Which ${what}? Name it.`);
  const byId = things.find(({ id }) => id === word);
  if (byId) return byId;
  const same = things.filter((thing) => words(thing).some((one) => one.trim().toLowerCase() === word.toLowerCase()));
  if (same.length > 1) throw new Error(`“${where}” has ${same.length} of the name “${word}”. Name the ${what} by its id.`);
  if (same.length === 0) throw new Error(`There is no ${what} “${word}” in “${where}”.`);
  return same[0];
}

/** What an entry without a ref goes by in the vault's check. */
const nameOf = (list: string, item: Entry) => said(item.ref) ?? (list === "projects" ? said(item.code) : (said(item.title) ?? said(item.name) ?? said(item.description)));

/**
 * New things of the same words, say a goal and the deliverable it leads to,
 * get refs that differ. Not where another entry refers to the words: which one
 * it means would be a guess. A milestone finds its deliverables by their words anyway.
 */
function refsApart(args: Entry): Entry {
  const plain = (name: string) => name.replace(/^new:/, "").toLowerCase();
  const lists = Object.entries(args).filter((entry): entry is [string, Entry[]] => entry[0] !== "operations" && Array.isArray(entry[1]));
  const items = lists.flatMap(([list, all]) => all.filter(isObject).map((item) => ({ list, item, name: plain(nameOf(list, item) ?? "") })));
  const meant = new Set(items.flatMap(({ item }) => ["scope", "wbs", "project", "parent", "roadmap"].flatMap((field) => plain(said(item[field]) ?? ""))));
  const apart = new Map<Entry, Entry>();
  for (const [index, { list, item, name }] of items.entries()) {
    const isClash = name !== "" && items.some((other) => other.item !== item && other.name === name);
    if (isClash && !said(item.ref) && (list === "deliverables" || !meant.has(name))) apart.set(item, { ...item, ref: `new:${list} ${index}` });
  }
  return { ...args, ...Object.fromEntries(lists.map(([list, all]) => [list, all.map((item) => apart.get(item) ?? item)])) };
}

/** What a new project or deliverable says of itself that the vault's own form has no field for: an operation after it. */
function besides(form: Entry, add: (document: string, type: string, input: Entry, label: string) => void): Entry {
  const refIn = (list: string, item: Entry) => {
    const name = nameOf(list, item) ?? "";
    return isNew(name) ? name : `new:${name}`;
  };
  const without = (list: string, field: string, use: (item: Entry, value: string, ref: string, label: string) => void) => {
    const items = form[list];
    if (!Array.isArray(items)) return {};
    const rest = (items as unknown[]).map((item, index) => {
      if (!isObject(item) || !(field in item)) return item;
      const { [field]: value, ...own } = item;
      const word = said(value);
      if (!word) return own;
      const ref = refIn(list, item);
      use(item, word, ref, `${ENTRY_WORDS[list]} ${index + 1}`);
      return { ...own, ref };
    });
    return { [list]: rest };
  };
  const goals = (Array.isArray(form.goals) ? (form.goals as unknown[]) : []).filter(isObject);
  /** A goal that is new as well may be named by its words. */
  const goalRef = (word: string) => {
    const made = goals.filter((goal) => said(goal.ref) === word || said(goal.description)?.toLowerCase() === word.toLowerCase());
    return made.length === 1 ? refIn("goals", made[0]) : word;
  };
  return {
    ...form,
    ...without("projects", "abstract", ({ scope }, abstract, id, label) => add(said(scope) ?? "", "UPDATE_PROJECT", { id, abstract }, label)),
    ...without("deliverables", "goal", ({ scope }, goal, deliverableId, label) => add(said(scope) ?? "", "LINK_DELIVERABLE_GOAL", { deliverableId, goalRef: goalRef(goal) }, label)),
  };
}

/**
 * Reads a filled-in form. `read` gives a document of the vault, or null.
 * Throws one sentence for each entry that can't be understood.
 */
export async function readForm(kind: WorkKind, args: Entry, read: (id: string) => Promise<LoadedDocument | null>): Promise<ReadForm> {
  const changes: Operation[] = [];
  const labels: string[] = [];
  const problems: string[] = [];
  const peopleAdded = new Set<string>();
  let label = "";
  const add = (document: string, type: string, input: Entry) => {
    changes.push({ kind: "operation", document, type, input });
    labels.push(label);
  };

  const open = async (meant: unknown, type: WorkDocType) => {
    const what = type === SCOPE_TYPE ? "scope of work" : "work breakdown";
    const id = said(meant);
    if (!id) throw new Error(`Which ${what}? Give its documentId.`);
    const document = await read(id);
    if (document?.documentType !== type || !document.state) throw new Error(`There is no ${what} with the id “${id}” in this vault.`);
    return { id, title: said((document.state as { title?: unknown }).title) ?? document.name ?? id, state: document.state as unknown };
  };
  const scopeOf = async (meant: unknown) => (await open(meant, SCOPE_TYPE)) as Scope;
  const breakdownOf = async (meant: unknown) => (await open(meant, WBS_TYPE)) as Breakdown;
  const projectIn = ({ state, title }: Scope, meant: unknown) => find(state.projects, meant, (one) => [one.code, one.title], "project", title);
  const deliverableIn = ({ state, title }: Scope, meant: unknown) => find(state.deliverables, meant, (one) => [one.code, one.title], "deliverable", title);
  const milestoneIn = ({ state, title }: Scope, meant: unknown) =>
    find(
      state.roadmaps.flatMap((roadmap) => roadmap.milestones.map((milestone) => ({ ...milestone, roadmapId: roadmap.id }))),
      meant,
      (one) => [one.sequenceCode, one.title],
      "milestone",
      title,
    );
  const goalIn = ({ state, title }: Breakdown, meant: unknown) => find(state.goals, meant, (one) => [one.description], "goal", title);

  /** Somebody by name, as the scope knows them; who isn't in it yet is added. */
  const person = ({ id: scope, state }: Scope, meant: unknown): string => {
    const name = said(meant);
    if (!name) throw new Error("Who? Give a name. Somebody can be replaced here, but not taken out.");
    const known = state.contributors.find((one) => one.id === name || one.name.trim().toLowerCase() === name.toLowerCase());
    if (known) return known.id;
    const ref = `new:person ${name.toLowerCase()}`;
    if (!peopleAdded.has(`${scope}|${ref}`)) {
      peopleAdded.add(`${scope}|${ref}`);
      add(scope, "ADD_AGENT", { id: ref, name });
    }
    return ref;
  };
  /** The change to the breakdown's side and to the project's side of their link. */
  const link = (scope: string, project: string, wbs: string, linked: boolean) => {
    add(scope, "LINK_PROJECT_WBS", { projectId: project, wbsRef: linked ? wbs : null });
    add(wbs, "SET_SOW_PROJECT_REF", { sowRef: linked ? scope : null, sowProjectId: linked ? project : null });
  };

  const updates: Record<string, (entry: Entry) => Promise<void>> = {
    goals: async (entry) => {
      const { status, blockReason, outcome, assignee, description, note } = entry;
      const breakdown = await breakdownOf(entry.wbs);
      const goal = goalIn(breakdown, entry.goal);
      if (description !== undefined) add(breakdown.id, "UPDATE_GOAL_DESCRIPTION", { id: goal.id, description });
      const next = status ?? (blockReason !== undefined && goal.status === "BLOCKED" ? "BLOCKED" : undefined);
      if (next === "BLOCKED" && !said(blockReason)) throw new Error("A blocked goal needs the reason (blockReason).");
      if (next !== "BLOCKED" && said(blockReason)) throw new Error("A reason for being blocked is only kept with the status BLOCKED.");
      if (next !== undefined) add(breakdown.id, "SET_GOAL_STATUS", defined({ id: goal.id, status: next, blockReason, outcome: said(outcome) }));
      else if (outcome !== undefined) add(breakdown.id, "SET_OUTCOME", { id: goal.id, outcome: said(outcome) ?? null });
      if (assignee !== undefined) add(breakdown.id, "ASSIGN_GOAL", { id: goal.id, assignee: said(assignee) ?? null });
      if (note !== undefined) {
        if (!said(note)) throw new Error("The note is empty.");
        add(breakdown.id, "ADD_NOTE", { goalId: goal.id, noteId: `new:note for ${label}`, note });
      }
    },
    deliverables: async (entry) => {
      const scope = await scopeOf(entry.scope);
      const { id } = deliverableIn(scope, entry.deliverable);
      const { title, code, description, status, percent } = entry;
      const owner = entry.owner === undefined ? undefined : person(scope, entry.owner);
      // First the progress, which sets a status of its own: the one that is given counts.
      if (percent !== undefined) add(scope.id, "SET_DELIVERABLE_PROGRESS", { id, workProgress: { percentage: percent } });
      const edit = defined({ title, code, description, status, owner });
      if (Object.keys(edit).length > 0) add(scope.id, "EDIT_DELIVERABLE", { id, ...edit });
    },
    projects: async (entry) => {
      const scope = await scopeOf(entry.scope);
      const { id } = projectIn(scope, entry.project);
      if ([...MONEY, "spent"].some((key) => entry[key] !== undefined)) throw new Error(`Budgets belong to “${KIND_LABELS.change_budgets}”.`);
      const edit = defined({ title: entry.title, code: entry.code, abstract: entry.abstract });
      if (Object.keys(edit).length > 0) add(scope.id, "UPDATE_PROJECT", { id, ...edit });
      if (entry.owner !== undefined) {
        const projectOwner = person(scope, entry.owner);
        add(scope.id, "UPDATE_PROJECT_OWNER", { id, projectOwner });
      }
      if (entry.status !== undefined) add(scope.id, "EDIT_DELIVERABLES_SET", { projectId: id, status: entry.status });
    },
    milestones: async (entry) => {
      const scope = await scopeOf(entry.scope);
      const { id, roadmapId } = milestoneIn(scope, entry.milestone);
      const target = targetDate(entry.target);
      if (target.problem) throw new Error(target.problem);
      const edit = defined({ title: entry.title, sequenceCode: entry.code, description: entry.description, deliveryTarget: target.date });
      if (Object.keys(edit).length > 0) add(scope.id, "EDIT_MILESTONE", { id, roadmapId, ...edit });
      if (entry.coordinator !== undefined) {
        const coordinator = person(scope, entry.coordinator);
        add(scope.id, "ADD_COORDINATOR", { id: coordinator, milestoneId: id });
      }
    },
    scopes: async (entry) => {
      const { id } = await scopeOf(entry.scope);
      const edit = defined({ title: entry.title, description: entry.description, status: entry.status });
      if (Object.keys(edit).length > 0) add(id, "EDIT_SCOPE_OF_WORK", edit);
    },
    breakdowns: async (entry) => {
      const breakdown = await breakdownOf(entry.wbs);
      const { sowRef, sowProjectId } = breakdown.state;
      if (entry.owner !== undefined) add(breakdown.id, "SET_OWNER", { owner: said(entry.owner) ?? null });
      if (entry.unlink === true) {
        if (!sowRef || !sowProjectId) throw new Error(`“${breakdown.title}” isn't linked to a project.`);
        const holder = await read(sowRef);
        const holds = (holder?.state as ScopeOfWorkState | null | undefined)?.projects?.some((one) => one.id === sowProjectId && one.wbsRef === breakdown.id);
        if (holds) link(sowRef, sowProjectId, breakdown.id, false);
        else add(breakdown.id, "SET_SOW_PROJECT_REF", { sowRef: null, sowProjectId: null });
      } else if (entry.scope !== undefined || entry.project !== undefined) {
        const scope = await scopeOf(entry.scope);
        const project = projectIn(scope, entry.project);
        if (sowRef && (sowRef !== scope.id || sowProjectId !== project.id)) {
          throw new Error(`“${breakdown.title}” already delivers a project. Unlink it first.`);
        }
        if (project.wbsRef && project.wbsRef !== breakdown.id) throw new Error(`Project “${project.title}” already has a work breakdown. Unlink that one first.`);
        link(scope.id, project.id, breakdown.id, true);
      }
    },
  };

  const budgets: Record<string, (entry: Entry) => Promise<void>> = {
    projects: async (entry) => {
      const scope = await scopeOf(entry.scope);
      const { id } = projectIn(scope, entry.project);
      const { budget, budgetType, currency, spent, spendingLimit, margin } = entry;
      if (budget !== undefined && entry.fromQuotes === true) throw new Error("Give a fixed budget or fromQuotes, not both.");
      const edit = defined({ budget: entry.fromQuotes === true ? null : budget, budgetType, currency });
      if (margin !== undefined) add(scope.id, "SET_PROJECT_MARGIN", { projectId: id, margin });
      if (Object.keys(edit).length > 0) add(scope.id, "UPDATE_PROJECT", { id, ...edit });
      const spending = defined({ actuals: spent, cap: spendingLimit });
      if (Object.keys(spending).length > 0) add(scope.id, "SET_PROJECT_EXPENDITURE", { projectId: id, ...spending });
    },
    deliverables: async (entry) => {
      const scope = await scopeOf(entry.scope);
      const { id } = deliverableIn(scope, entry.deliverable);
      const quote = defined({ quantity: entry.quantity, unit: entry.unit, unitCost: entry.unitCost, margin: entry.margin });
      if (Object.keys(quote).length > 0) add(scope.id, "SET_DELIVERABLE_BUDGET_ANCHOR_PROJECT", { deliverableId: id, ...quote });
      if (entry.paidBy !== undefined) {
        const payer = projectIn(scope, entry.paidBy);
        // Two projects that list it would both count it.
        for (const one of scope.state.projects) {
          if (one.id !== payer.id && one.scope?.deliverables.includes(id)) add(scope.id, "REMOVE_DELIVERABLE_IN_SET", { deliverableId: id, projectId: one.id });
        }
        add(scope.id, "ADD_DELIVERABLE_IN_SET", { deliverableId: id, projectId: payer.id });
      }
    },
  };

  const deletions: { document: string }[] = [];
  /** Whole documents that go: nothing in them has to be put right first. */
  const going = new Set((Array.isArray(args.documents) ? (args.documents as unknown[]) : []).map((one) => (isObject(one) ? said(one.document) : undefined)));
  const removals: Record<string, (entry: Entry) => Promise<void>> = {
    goals: async (entry) => {
      const breakdown = await breakdownOf(entry.wbs);
      add(breakdown.id, "DELETE_GOAL", { id: goalIn(breakdown, entry.goal).id });
    },
    deliverables: async (entry) => {
      const scope = await scopeOf(entry.scope);
      add(scope.id, "REMOVE_DELIVERABLE", { id: deliverableIn(scope, entry.deliverable).id });
    },
    projects: async (entry) => {
      const scope = await scopeOf(entry.scope);
      const project = projectIn(scope, entry.project);
      // Its breakdown stays, and must not point at a project that is gone.
      const breakdown = project.wbsRef ? await read(project.wbsRef) : null;
      const back = breakdown?.state as WorkBreakdownStructureState | null | undefined;
      if (breakdown?.documentType === WBS_TYPE && !going.has(breakdown.documentId) && back?.sowRef === scope.id && back.sowProjectId === project.id) {
        add(breakdown.documentId, "SET_SOW_PROJECT_REF", { sowRef: null, sowProjectId: null });
      }
      add(scope.id, "REMOVE_PROJECT", { projectId: project.id });
    },
    milestones: async (entry) => {
      const scope = await scopeOf(entry.scope);
      const { id, roadmapId } = milestoneIn(scope, entry.milestone);
      add(scope.id, "REMOVE_MILESTONE", { id, roadmapId });
    },
    roadmaps: async (entry) => {
      const scope = await scopeOf(entry.scope);
      add(scope.id, "REMOVE_ROADMAP", { id: find(scope.state.roadmaps, entry.roadmap, (one) => [one.title], "roadmap", scope.title).id });
    },
    people: async (entry) => {
      const scope = await scopeOf(entry.scope);
      add(scope.id, "REMOVE_AGENT", { id: find(scope.state.contributors, entry.person, (one) => [one.name], "person", scope.title).id });
    },
    documents: (entry) => {
      const id = said(entry.document);
      if (!id) return Promise.reject(new Error("Which one? Give its documentId."));
      if (!deletions.some(({ document }) => document === id)) deletions.push({ document: id });
      return Promise.resolve();
    },
  };

  /** One of the models' operations, if it is one that this kind of change may use. */
  const operation = (entry: Entry): Promise<void> => {
    const document = said(entry.document);
    const type = said(entry.type)?.toUpperCase();
    const input = inputOf(entry.input);
    if (!document || !type || !input) return Promise.reject(new Error("An operation needs document, type and input, the input as JSON."));
    const kinds = kindsOf(type, input);
    if (type === "LINK_PROJECT_WBS" || type === "SET_SOW_PROJECT_REF") {
      return Promise.reject(new Error("A project and its work breakdown are linked with breakdowns, which sets both sides."));
    }
    if (!kinds.includes(kind)) {
      const home = kinds.length > 0 ? ` It belongs to “${KIND_LABELS[kinds[0]]}”.` : " Give what is about money apart from the rest.";
      return Promise.reject(new Error(`“${inWords(type)}” can't be done with “${KIND_LABELS[kind]}”.${home}`));
    }
    if (type === "SET_GOAL_STATUS" && input.status !== "BLOCKED" && said(input.blockReason)) {
      return Promise.reject(new Error("A reason for being blocked is only kept with the status BLOCKED."));
    }
    add(document, type, input);
    return Promise.resolve();
  };

  const handlers = { plan_work: {}, update_work: updates, change_budgets: budgets, remove_work: removals }[kind] as typeof updates;
  const form: Record<string, unknown> = {};
  for (const [list, given] of Object.entries(args)) {
    if (given === undefined || given === null) continue;
    const handle = list === "operations" ? operation : handlers[list];
    const isPlanned = kind === "plan_work" && list !== "operations" && list in LISTS.plan_work();
    if (!Array.isArray(given) || !(handle || isPlanned)) {
      problems.push(`“${list}” isn't a list that “${KIND_LABELS[kind]}” takes.`);
      continue;
    }
    if (isPlanned) form[list] = given;
    for (const [index, item] of (given as unknown[]).entries()) {
      label = `${ENTRY_WORDS[list]} ${index + 1}`;
      const entry = isObject(item) ? item : {};
      const before = changes.length + deletions.length;
      try {
        if (isPlanned && list === "projects" && entry.budget !== undefined) {
          throw new Error(`A fixed budget belongs to “${KIND_LABELS.change_budgets}”, once the project is there.`);
        }
        if (isPlanned) continue;
        await handle(entry);
        if (changes.length + deletions.length === before && list !== "documents") throw new Error("It says nothing that is to change.");
      } catch (error) {
        problems.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  if (problems.length > 0) throw new Error(problems.join(" "));
  const whole = besides(refsApart(form), (document, type, input, of) => {
    label = of;
    add(document, type, input);
  });
  return { form: { ...whole, changes, deletions }, labels };
}
