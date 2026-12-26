/**
 * What a change to work does, in lines for the person who decides about it:
 * what is new, what is different from before, what goes.
 *
 * Read from the documents as they are and as they would be, not from what was
 * asked for. So a line can't promise something that the model does otherwise,
 * and what goes along with a change is there too: the deliverables of a
 * project that is removed, the status that a progress sets.
 */
import type { ScopeOfWorkState } from "document-models/scope-of-work";
import type { WorkBreakdownStructureState } from "document-models/work-breakdown-structure";
import { SCOPE_TYPE, type WorkDocType } from "../../editors/knowledge-vault/lib/chat/work-changes.js";

export interface Line {
  label: string;
  before?: string;
  after: string;
}
/** A document before and after; null where there is none. */
export interface Difference {
  type: WorkDocType;
  title: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

/** The most a line's value holds; longer texts go on in the next line. */
const MOST_LETTERS = 2_000;
const MOST_LABEL = 120;
const EMPTY = "(empty)";

/** Something in a document that people know by a name. */
interface Thing {
  id: string;
  /** "project", with its plural. */
  what: string;
  many: string;
  name: string;
  /** What it lies in, for a new one: "in “Plan”". */
  where: string;
  /** How deep it lies under others of its kind. */
  depth: number;
  fields: Record<string, string>;
}

const cut = (text: string, most: number) => (text.length > most ? `${text.slice(0, most - 1)}…` : text);
const quoted = (text: string) => `“${cut(text, 70)}”`;
const coded = (code: string, title: string) => [code, title].filter(Boolean).join(" ") || "without a name";
/** "IN_PROGRESS" → "In progress". */
const status = (value: string | null | undefined) =>
  value === "WONT_DO" ? "Won't do" : value === "TODO" ? "To do" : value ? value[0] + value.slice(1).toLowerCase().replace(/_/g, " ") : "";
const amount = (value: number | null | undefined) => (typeof value === "number" ? String(value) : "");
const list = (values: readonly string[] | null | undefined) => (values ?? []).join("\n");

type Progress = NonNullable<ScopeOfWorkState["deliverables"][number]["workProgress"]>;
function progress(value: Progress | null | undefined): string {
  if (!value) return "";
  if (typeof value.value === "number") return `${value.value} %`;
  if (typeof value.total === "number") return `${value.completed ?? 0} of ${value.total} story points`;
  return typeof value.done === "boolean" ? (value.done ? "Done" : "Not done") : "";
}

/** What a document's id is called; the ids of things inside of one stand in its own state. */
export type TitleOf = (id: string) => string;

function thingsInScope(state: ScopeOfWorkState, title: string, titleOf: TitleOf): Thing[] {
  const inScope = `in ${quoted(title)}`;
  const people = new Map(state.contributors.map(({ id, name }) => [id, name]));
  const person = (id: string | null | undefined) => (id ? (people.get(id) ?? "somebody unknown") : "");
  const deliverables = new Map(state.deliverables.map((one) => [one.id, coded(one.code, one.title)]));
  const named = (ids: readonly string[] | undefined) => list(ids?.map((id) => deliverables.get(id) ?? "something unknown"));
  const things: Thing[] = [];
  const add = (thing: Omit<Thing, "depth">) => things.push({ depth: 0, ...thing });

  for (const one of state.contributors) {
    add({ id: `person ${one.id}`, what: "person", many: "people", name: one.name, where: inScope, fields: { name: one.name, description: one.description ?? "", picture: one.icon ?? "" } });
  }
  for (const one of state.projects) {
    add({
      id: `project ${one.id}`, what: "project", many: "projects", name: coded(one.code, one.title), where: inScope,
      fields: {
        code: one.code, title: one.title, "short name": one.slug, about: one.abstract ?? "", owner: person(one.projectOwner), status: status(one.scope?.status),
        "budget type": one.budgetType ?? "", currency: one.currency ?? "", "fixed budget": amount(one.targetBudget), budget: amount(one.budget),
        spent: amount(one.expenditure?.actuals), "spending limit": one.expenditure?.cap ? amount(one.expenditure.cap) : "",
        "pays for": named(one.scope?.deliverables), "work breakdown": one.wbsRef ? titleOf(one.wbsRef) : "",
        "notes and maps": list((one.knowledgeRefs ?? []).map(titleOf)), links: list(one.references), picture: one.imageUrl ?? "",
      },
    });
  }
  for (const one of state.deliverables) {
    const payer = state.projects.find((project) => project.scope?.deliverables.includes(one.id));
    const quote = one.budgetAnchor;
    const costs = quote && (quote.quantity || quote.unitCost || quote.margin);
    add({
      id: `deliverable ${one.id}`, what: "deliverable", many: "deliverables", name: coded(one.code, one.title),
      where: payer ? `in project ${quoted(coded(payer.code, payer.title))}` : inScope,
      fields: {
        code: one.code, title: one.title, description: one.description, owner: person(one.owner), status: status(one.status), progress: progress(one.workProgress),
        costs: costs ? `${quote.quantity} ${quote.unit === "StoryPoints" ? "story points" : "hours"} at ${quote.unitCost}, margin ${quote.margin} %${quote.marginPinned ? " (fixed)" : ""}` : "",
        "key results": list(one.keyResults.map(({ title: result, link }) => [result, link].filter(Boolean).join(" "))),
        goal: one.goalRef ? titleOf(one.goalRef) : "", picture: one.icon ?? "",
      },
    });
  }
  for (const roadmap of state.roadmaps) {
    add({ id: `roadmap ${roadmap.id}`, what: "roadmap", many: "roadmaps", name: roadmap.title, where: inScope, fields: { title: roadmap.title, "short name": roadmap.slug, description: roadmap.description } });
    for (const one of roadmap.milestones) {
      add({
        id: `milestone ${one.id}`, what: "milestone", many: "milestones", name: coded(one.sequenceCode, one.title), where: `on roadmap ${quoted(roadmap.title)}`,
        fields: {
          code: one.sequenceCode, title: one.title, description: one.description, date: one.deliveryTarget, status: status(one.scope?.status),
          "coordinated by": list(one.coordinators.map(person)), deliverables: named(one.scope?.deliverables),
        },
      });
    }
  }
  return things;
}

function thingsInBreakdown(state: WorkBreakdownStructureState, title: string): Thing[] {
  const goals = new Map(state.goals.map((goal) => [goal.id, goal]));
  const called = (id: string | null | undefined) => (id ? cut(goals.get(id)?.description ?? "something unknown", 200) : "");
  const depthOf = (id: string | null | undefined, seen = 0): number => (id && seen < 20 ? 1 + depthOf(goals.get(id)?.parentId, seen + 1) : 0);
  return state.goals.flatMap((goal) => [
    {
      id: `goal ${goal.id}`, what: "goal", many: "goals", name: goal.description, where: `in ${quoted(title)}`, depth: depthOf(goal.parentId),
      fields: {
        text: goal.description, status: status(goal.status), "worked on by": goal.assignee ?? "", under: called(goal.parentId),
        "waits for": list(goal.dependencies.map(called)), "why it is blocked": goal.blockReason ?? "", outcome: goal.outcome ?? "",
      },
    },
    ...goal.notes.map((note) => ({
      id: `note ${goal.id} ${note.id}`, what: "note", many: "notes", name: note.note, where: `on goal ${quoted(goal.description)}`, depth: 0,
      fields: { text: note.note, author: note.author ?? "" },
    })),
  ]);
}

/** What a document says about itself. */
function ownFields(type: WorkDocType, state: Record<string, unknown>, titleOf: TitleOf): Record<string, string> {
  if (type === SCOPE_TYPE) {
    const scope = state as unknown as ScopeOfWorkState;
    return { title: scope.title, description: scope.description, status: status(scope.status) };
  }
  const { owner, references, sowRef } = state as unknown as WorkBreakdownStructureState;
  return { owner: owner ?? "", links: list(references), "delivers a project of": sowRef ? titleOf(sowRef) : "" };
}

/** Fields that a new or a removed thing is not told with: its name says them, or its place. */
const SAID_BY_NAME = new Set(["name", "title", "code", "text", "pays for"]);

/** New or removed things of one kind and place, each in a line of its own with what is known about it. */
function told(group: readonly Thing[]): string {
  const names = new Set(group.map(({ name }) => cut(name, 200)));
  const top = Math.min(...group.map(({ depth }) => depth));
  return group
    .map(({ what, name, depth, fields }) => {
      // As every new one starts, or nothing at all.
      const isUsual = (key: string, value: string) =>
        !value || value === "0" || value === "0 %" || (key === "status" && value === (what === "goal" ? "To do" : "Draft")) || (key === "under" && names.has(value));
      const facts = Object.entries(fields).flatMap(([key, value]) => (SAID_BY_NAME.has(key) || isUsual(key, value) ? [] : [`${key}: ${value.replace(/\n/g, ", ")}`]));
      return `${"  ".repeat(depth - top)}${depth > top ? "– " : ""}${name}${facts.length > 0 ? ` (${facts.join("; ")})` : ""}`;
    })
    .join("\n");
}

/** A text in pieces that fit a line, broken between its own lines where it can be. */
function pieces(text: string): string[] {
  const found: string[] = [];
  let rest = text;
  while (rest.length > MOST_LETTERS) {
    const at = rest.lastIndexOf("\n", MOST_LETTERS);
    const end = at > MOST_LETTERS / 2 ? at : MOST_LETTERS;
    found.push(rest.slice(0, end));
    rest = rest.slice(end).replace(/^\n/, "");
  }
  return [...found, rest];
}
function line(label: string, after: string, before?: string): Line[] {
  const now = pieces(after);
  const then = before === undefined ? [] : pieces(before);
  return Array.from({ length: Math.max(now.length, then.length) }, (_, index) => ({
    label: cut(index === 0 ? label : `${cut(label, MOST_LABEL - 12)} (part ${index + 1})`, MOST_LABEL),
    ...(before === undefined ? {} : { before: then[index] ?? "…" }),
    after: now[index] ?? "…",
  }));
}

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
/** Things of a kind and a place together: "3 new goals in “Plan”". */
function grouped(things: readonly Thing[], label: (count: string, one: Thing) => string): { label: string; text: string }[] {
  const groups = new Map<string, Thing[]>();
  for (const thing of things) {
    const key = `${thing.what} ${thing.where}`;
    groups.set(key, [...(groups.get(key) ?? []), thing]);
  }
  return [...groups.values()].map((group) => ({
    label: label(group.length === 1 ? group[0].what : `${group.length} ${group[0].many}`, group[0]),
    text: told(group),
  }));
}

/** The lines for one document. */
export function linesOf({ type, title, before, after }: Difference, titleOf: TitleOf): Line[] {
  const kind = type === SCOPE_TYPE ? "scope of work" : "work breakdown";
  const thingsIn = (state: Record<string, unknown> | null, called: string): Thing[] =>
    !state ? [] : type === SCOPE_TYPE ? thingsInScope(state as unknown as ScopeOfWorkState, called, titleOf) : thingsInBreakdown(state as unknown as WorkBreakdownStructureState, called);
  const then = new Map(thingsIn(before, title).map((thing) => [thing.id, thing]));
  const now = new Map(thingsIn(after, title).map((thing) => [thing.id, thing]));

  if (!after) {
    const inside = grouped([...then.values()], (count) => count).map(({ label, text }) => `${capital(label)}:\n${text}`);
    return line(`The whole ${kind} is deleted`, "deleted, with everything in it", [title, ...inside].join("\n"));
  }
  const lines: Line[] = [];
  const own = ownFields(type, after, titleOf);
  if (before) {
    const old = ownFields(type, before, titleOf);
    for (const [key, value] of Object.entries(own)) {
      if (value !== old[key]) lines.push(...line(`${capital(kind)} ${quoted(title)}: ${key}`, value || EMPTY, old[key] || EMPTY));
    }
  } else {
    const facts = Object.entries(own).filter(([key, value]) => value && key !== "title");
    lines.push(...line(`New ${kind}`, [title, ...facts.map(([key, value]) => `${key}: ${value}`)].join("\n")));
  }
  const added = [...now.values()].filter(({ id }) => !then.has(id));
  for (const { label, text } of grouped(added, (count, one) => `${/^\d/.test(count) ? count.replace(" ", " new ") : `New ${count}`} ${one.where}`)) lines.push(...line(label, text));
  for (const [id, thing] of now) {
    const old = then.get(id);
    if (!old) continue;
    for (const [key, value] of Object.entries(thing.fields)) {
      if (value !== old.fields[key]) lines.push(...line(`${capital(thing.what)} ${quoted(old.name)}: ${key}`, value || EMPTY, old.fields[key] || EMPTY));
    }
  }
  const gone = [...then.values()].filter(({ id }) => !now.has(id));
  for (const { label, text } of grouped(gone, (count, one) => `${capital(count)} removed ${one.where}`)) lines.push(...line(label, "removed", text));

  // Only the order is different: nothing above says so.
  const order = [...now.keys()].join("\n");
  if (then.size === now.size && gone.length === 0 && order !== [...then.keys()].join("\n")) {
    const read = (things: Map<string, Thing>) => [...things.values()].filter(({ what }) => what === "goal").map(({ name, depth }) => `${"  ".repeat(depth)}${name}`).join("\n");
    lines.push(...line(`Order of the goals in ${quoted(title)}`, read(now), read(then)));
  }
  return lines;
}
