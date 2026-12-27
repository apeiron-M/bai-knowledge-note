/** Changes to work for bots of other apps: planned without writing, then done exactly so, on a Switchboard in memory that runs the models' own reducers. */
import "../../editors/shared/test/browser-globals.js";
import { hasDerivedDocumentId, type PHDocument } from "document-model";
import { beforeEach, describe, expect, it } from "vitest";
import type { ScopeOfWorkState } from "document-models/scope-of-work";
import type { WorkBreakdownStructureState } from "document-models/work-breakdown-structure";
import { applyWorkProposal } from "../../editors/knowledge-vault/hooks/use-work-proposal.js";
import { linkedWorkDocs, loadedWorkDocs } from "../../editors/knowledge-vault/lib/chat/test/work-fixtures.js";
import {
  FORM_EXAMPLE,
  SCOPE_TYPE,
  WBS_TYPE,
  WORK_OPERATIONS,
  checkProposal,
  formToChanges,
  inputSignature,
  runSteps,
  workCopy,
  type LoadedDocument,
  type Step,
  type WorkCopy,
  type WorkDocType,
} from "../../editors/knowledge-vault/lib/chat/work-changes.js";
import { assistant } from "./assistant.js";
import { OTHER_OPERATIONS, WORK_KINDS, kindsOf, type WorkKind } from "./changes-work-forms.js";
import { workChanges, type ChangeContext, type ChangePlan } from "./changes-work.js";
import { MOST_OF_AN_ANSWER, planFrom } from "./power-chat-limits.fixture.js";

type Held = { type: string; name: string; copy: WorkCopy | null; state: unknown; revision: number };
type Job = { documentIdOrSlug: string; actions: { id: string; type: string; input: Record<string, unknown>; timestampUtcMs: string }[] };

class Switchboard {
  docs = new Map<string, Held>();
  folders = [{ id: "folder-projects", kind: "folder", name: "projects", parentFolder: null as string | null }];
  placed = new Map<string, string>();
  writes: string[] = [];
  /** Whether a new document's id follows from its header, as a Switchboard has it on 6.3, or may be chosen. */
  signaturePolicy = "v2-required";
  /** Refuses a write as the network or somebody's rights would, before it is stored. */
  refuse: (write: string) => string | null = () => null;

  constructor(docs: Map<string, LoadedDocument> = linkedWorkDocs()) {
    for (const [id, { documentType, name, state }] of docs) {
      const isWork = documentType === SCOPE_TYPE || documentType === WBS_TYPE;
      this.docs.set(id, { type: documentType, name: name ?? "", state, copy: isWork ? workCopy(documentType, state!) : null, revision: 7 });
    }
  }
  scope(id = "scope-1") {
    return this.docs.get(id)!.copy!.doc.state.global as ScopeOfWorkState;
  }
  breakdown(id = "wbs-1") {
    return this.docs.get(id)!.copy!.doc.state.global as WorkBreakdownStructureState;
  }
  ofType(type: WorkDocType, not: string) {
    return [...this.docs].filter(([id, held]) => held.type === type && id !== not).map(([id]) => id);
  }

  ask: ChangeContext["ask"] = (subgraph, query, variables = {}) => {
    expect(query).not.toMatch(/mutation/);
    expect(subgraph).toBeNull();
    if (query.includes("createDefaults")) return Promise.resolve({ createDefaults: { signaturePolicy: this.signaturePolicy, protocolVersions: { "base-reducer": 3 } } });
    if (variables.id === "drive-1") {
      const files = [...this.docs].map(([id, { name, type }]) => ({ id, kind: "file", name, documentType: type, parentFolder: this.placed.get(id) ?? null }));
      return Promise.resolve({ document: { document: { state: { global: { nodes: [...this.folders, ...files] } } } } });
    }
    const held = this.docs.get(variables.id as string);
    if (!held) return Promise.reject(new Error("Document not found"));
    const global = structuredClone(held.copy?.doc.state.global ?? held.state);
    const revisionsList = [{ scope: "document", revision: 1 }, { scope: "global", revision: held.revision }];
    return Promise.resolve({ document: { document: { id: variables.id, name: held.name, documentType: held.type, state: { global }, revisionsList } } });
  };

  change: ChangeContext["change"] = (subgraph, mutation, variables = {}) => {
    expect(subgraph).toBeNull();
    const write = (what: string) => {
      const refused = this.refuse(what);
      if (refused) throw new Error(refused);
      this.writes.push(what);
    };
    try {
      if (mutation.includes("createDocument(")) {
        const { header, state } = structuredClone(variables.document) as PHDocument & { header: { documentType: WorkDocType }; state: { global: object } };
        write(`create ${header.name}`);
        expect(variables.drive).toBe("drive-1");
        expect(header.protocolVersions).toMatchObject({ "base-reducer": 3 });
        expect(hasDerivedDocumentId(header)).toBe(this.signaturePolicy === "v2-required");
        if (this.docs.has(header.id)) throw new Error("already exists");
        expect(state.global).toEqual(workCopy(header.documentType).doc.state.global);
        this.docs.set(header.id, { type: header.documentType, name: header.name, state: null, copy: workCopy(header.documentType), revision: 0 });
        return Promise.resolve({ createDocument: { id: header.id } });
      }
      if (mutation.includes("deleteDocument(")) {
        write(`delete ${this.docs.get(variables.id as string)?.name}`);
        if (!this.docs.delete(variables.id as string)) throw new Error("Document not found");
        return Promise.resolve({ deleteDocument: true });
      }
      const [job, ...more] = variables.jobs as Job[];
      expect(more).toEqual([]);
      const id = job.documentIdOrSlug;
      write(`${job.actions.map(({ type }) => type).join("+")} on ${this.docs.get(id)?.name ?? id}`);
      // One time for all of them, and ids that keep their order.
      expect(new Set(job.actions.map(({ timestampUtcMs }) => timestampUtcMs)).size).toBe(1);
      expect(job.actions.map(({ id: one }) => one)).toEqual(job.actions.map(({ id: one }) => one).sort());
      const done = (kinds: object[]) => Promise.resolve({ executeBatch: { jobs: [{ job: { status: "READ_READY", error: null, result: { actions: kinds } } }] } });
      if (id === "drive-1") {
        for (const { input } of job.actions) this.placed.set(input.srcFolder as string, input.targetParentFolder as string);
        return done([]);
      }
      const held = this.docs.get(id)!;
      held.revision += job.actions.length;
      return done(
        job.actions.map((action) => {
          const refused = runSteps(held.copy!, [action]);
          return refused ? { kind: "reducer-error", message: refused.error } : { kind: "applied" };
        }),
      );
    } catch (error) {
      return Promise.reject(error instanceof Error ? error : new Error(String(error)));
    }
  };
}

let vault: Switchboard;
beforeEach(() => {
  vault = new Switchboard();
});
const context = (changeId = "change-1"): ChangeContext => ({
  driveId: "drive-1",
  signal: new AbortController().signal,
  memory: new Map(),
  names: () => Promise.resolve(new Map()),
  ask: vault.ask,
  change: vault.change,
  by: { bot: "Nova", owner: "Ada", asker: "Tom Reed", decided: "Ada" },
  changeId,
});
const offered = (kind: WorkKind) => workChanges.find(({ name }) => name === kind)!;
/** Plans, and makes sure that nothing was written and that all of it survives being kept as JSON. */
async function planned(kind: WorkKind, args: Record<string, unknown>): Promise<ChangePlan> {
  const before = vault.writes.length;
  const plan = await offered(kind).plan(args, context());
  planFrom(plan);
  expect(vault.writes).toHaveLength(before);
  expect(plan.title.length).toBeLessThanOrEqual(120);
  expect(plan.lines.length).toBeGreaterThan(0);
  expect(plan.lines.every(({ label, before: was = "", after }) => label.length <= 120 && after.length <= 2000 && was.length <= 2000)).toBe(true);
  expect(JSON.stringify([plan.title, plan.lines])).not.toContain("new:");
  return JSON.parse(JSON.stringify(plan)) as ChangePlan;
}
const run = (kind: WorkKind, plan: ChangePlan, changeId?: string) => offered(kind).run(plan.todo, context(changeId));
async function done(kind: WorkKind, args: Record<string, unknown>) {
  const plan = await planned(kind, args);
  return { plan, answer: await run(kind, plan) };
}
const ALL_THERE = "Done. Read again from the vault: all of it is there as shown.";
const refusal = (kind: WorkKind, args: Record<string, unknown>) =>
  offered(kind)
    .plan(args, context())
    .then(
      () => "planned",
      (error: Error) => error.message,
    );

describe("the offer", () => {
  it("stands beside the tools, one kind for each question that people have about it", () => {
    expect(assistant.changes.map(({ name, careful }) => [name, careful])).toEqual(expect.arrayContaining([["plan_work", false], ["update_work", false], ["change_budgets", true], ["remove_work", true]]));
    for (const { label, about, description } of workChanges) {
      expect(label.length).toBeLessThanOrEqual(60);
      expect(about.length).toBeLessThanOrEqual(200);
      expect(description.length).toBeLessThanOrEqual(4000);
    }
  });

  it("has forms of the plain sort that Power Chat hands on: nothing in them is cut or lost", () => {
    const look = (schema: Record<string, unknown>, depth: number) => {
      expect(depth).toBeLessThanOrEqual(4);
      expect(Object.keys(schema).filter((key) => !["type", "description", "enum", "items", "properties", "required"].includes(key))).toEqual([]);
      expect(((schema.description ?? "") as string).length).toBeLessThanOrEqual(4000);
      if (schema.enum) expect((schema.enum as string[]).length).toBeGreaterThan(1);
      if (schema.items) look(schema.items as Record<string, unknown>, depth + 1);
      for (const inner of Object.values((schema.properties ?? {}) as Record<string, Record<string, unknown>>)) look(inner, depth + 1);
    };
    for (const { parameters } of workChanges) look(parameters, 0);
  });

  it("puts each operation of the models in one kind, so that nothing slips under a switch it doesn't belong to", () => {
    const all = Object.values(WORK_OPERATIONS).flat();
    for (const type of all) {
      const kinds = kindsOf(type, {});
      expect(kinds.length, type).toBeGreaterThan(0);
      if (/^(DELETE|REMOVE)_(GOAL|PROJECT|DELIVERABLE|MILESTONE|ROADMAP|AGENT|NOTE|KEY_RESULT)$/.test(type)) expect(kinds, type).toEqual(["remove_work"]);
      if (/BUDGET|MARGIN|EXPENDITURE/.test(type)) expect(kinds, type).toEqual(["change_budgets"]);
    }
    for (const kind of WORK_KINDS) for (const [docType, type] of OTHER_OPERATIONS[kind] ?? []) {
      expect(inputSignature(docType, type), type).not.toBe("");
      expect(kindsOf(type, {}), type).toContain(kind);
    }
  });
});

describe("planning new work", () => {
  const { summary: _summary, ...EXAMPLE } = FORM_EXAMPLE;

  const OPEN = "the project “Infrastructure” has no description; the deliverable “Servers in production” has no owner, no goal that delivers it.";

  it("makes a project whole in one go, and then has nothing left open", async () => {
    const [project] = EXAMPLE.projects;
    const [deliverable] = EXAMPLE.deliverables;
    for (const goal of ["new:servers", "Provision servers"]) {
      vault = new Switchboard();
      const { plan, answer } = await done("plan_work", {
        ...EXAMPLE,
        projects: [{ ...project, ref: undefined, abstract: "Servers of our own." }],
        breakdowns: [{ ...EXAMPLE.breakdowns[0], project: "new:INF" }],
        deliverables: [{ ...deliverable, project: "new:INF", owner: "Bob", goal }],
      });
      expect(plan.lines.map(({ label }) => label)).not.toContain("Still open after this");
      expect(answer.text).toBe(ALL_THERE);
      const [scopeId, wbsId] = answer.documents.map(({ id }) => id);
      expect(vault.scope(scopeId).projects[0].abstract).toBe("Servers of our own.");
      expect(vault.scope(scopeId).deliverables[0].goalRef).toBe(vault.breakdown(wbsId).goals[0].id);
    }
    expect(await refusal("plan_work", { deliverables: [{ scope: "scope-1", project: "proj-kv", title: "Export", goal: "g-x" }] })).toBe(
      "Deliverable 1: There is no such goal in the work breakdowns of this scope's projects.",
    );
    // Planning leaves alone what is there.
    expect(await refusal("plan_work", { operations: [{ document: "scope-1", type: "LINK_DELIVERABLE_GOAL", input: '{"deliverableId":"del-1","goalRef":"g-a"}' }] })).toContain("belongs to “Update work”");
  });

  it("says of much that is open as much as an answer holds, and how much more there is", async () => {
    const deliverables = Array.from({ length: 12 }, (_, i) => ({ scope: "scope-1", project: "proj-kv", title: `Export number ${i + 1} ${"of the shop ".repeat(12)}`.trim() }));
    const { plan, answer } = await done("plan_work", { deliverables });
    planFrom(plan);
    expect(answer.text.length).toBeLessThanOrEqual(MOST_OF_AN_ANSWER);
    expect(answer.text).toMatch(/ Still open: the deliverable “Export number 1 .*; and \d+ more\.$/);
  });

  it("shows what will be there, touches only the drive, and makes it", async () => {
    const plan = await planned("plan_work", EXAMPLE);
    expect(plan.touches).toEqual(["drive-1"]);
    expect(plan.lines).toEqual([
      { label: "New scope of work", after: "Operations 2027\nstatus: Draft" },
      { label: "New person in “Operations 2027”", after: "Bob" },
      { label: "New project in “Operations 2027”", after: "INF Infrastructure (owner: Bob; budget type: OPEX; currency: EUR; work breakdown: Infrastructure plan)" },
      { label: "New deliverable in project “INF Infrastructure”", after: "INF-1 Servers in production" },
      { label: "New roadmap in “Operations 2027”", after: "2027 launch" },
      { label: "New milestone on roadmap “2027 launch”", after: "M1 Servers live (date: 2027-03-31; deliverables: INF-1 Servers in production)" },
      { label: "New work breakdown", after: "Infrastructure plan\ndelivers a project of: Operations 2027" },
      { label: "2 new goals in “Infrastructure plan”", after: "Provision servers\n  – Point the domain" },
      { label: "Still open after this", after: OPEN },
    ]);
    const { text, documents } = await run("plan_work", plan);
    expect(text).toBe(`${ALL_THERE} Still open: ${OPEN}`);
    expect(documents.map(({ title }) => title)).toEqual(["Operations 2027", "Infrastructure plan"]);
    const [scopeId, wbsId] = documents.map(({ id }) => id);
    expect(vault.scope(scopeId).projects[0]).toMatchObject({ code: "INF", wbsRef: wbsId });
    expect(vault.breakdown(wbsId)).toMatchObject({ sowRef: scopeId, sowProjectId: vault.scope(scopeId).projects[0].id });
    expect([vault.placed.get(scopeId), vault.placed.get(wbsId)]).toEqual(["folder-projects", "folder-projects"]);
    expect(JSON.stringify([vault.scope(scopeId), vault.breakdown(wbsId)])).not.toContain("new:");
  });

  it("makes of a proposal what the vault's own button makes of it", async () => {
    // Ids are made differently: told apart by the order in which they first stand there.
    const nameless = (states: unknown[]) => {
      const seen = new Map<string, string>();
      return JSON.parse(JSON.stringify(states).replace(/[0-9a-f]{8}-[0-9a-f-]{27}|[\w-]{43}(?=")|id-\d+-made/g, (id) => seen.get(id) ?? (seen.set(id, `#${seen.size}`), `#${seen.size - 1}`))) as unknown;
    };
    const form = {
      ...EXAMPLE,
      goals: [...EXAMPLE.goals, { wbs: "wbs-1", description: "Tell people", parent: "g-root", assignee: "Alice" }],
      deliverables: [...EXAMPLE.deliverables, { scope: "scope-1", project: "proj-kv", title: "Export", code: "KV-3", owner: "Carol", status: "TODO" }],
    };
    await done("plan_work", form);
    const mine = [vault.scope(vault.ofType(SCOPE_TYPE, "scope-1")[0]), vault.breakdown(vault.ofType(WBS_TYPE, "wbs-1")[0]), vault.scope(), vault.breakdown()];

    const docs = linkedWorkDocs();
    const theirs = new Map<string, WorkCopy>([["scope-1", workCopy(SCOPE_TYPE, docs.get("scope-1")!.state!)], ["wbs-1", workCopy(WBS_TYPE, docs.get("wbs-1")!.state!)]]);
    const checked = checkProposal({ changes: formToChanges(form) }, docs);
    if (!checked.ok) throw new Error(checked.errors.join());
    let made = 0;
    const outcome = await applyWorkProposal(
      checked.proposal,
      "drive-1",
      {
        check: () => Promise.reject(new Error("not edited")),
        createDocument: ({ documentType }) => {
          const id = `id-${++made}-made`;
          theirs.set(id, workCopy(documentType as WorkDocType));
          return Promise.resolve(id);
        },
        apply: (actions, id) => {
          const refused = runSteps(theirs.get(id)!, actions as Step[]);
          return Promise.resolve(refused ? [refused.error] : []);
        },
        deleteDocument: () => Promise.resolve(),
        refresh: () => {},
      },
      undefined,
      () => `id-${++made}-made`,
    );
    expect(outcome.status).toBe("applied");
    const [scopeId, wbsId] = outcome.created.map(({ documentId }) => documentId);
    expect(nameless(mine)).toEqual(nameless([scopeId, wbsId, "scope-1", "wbs-1"].map((id) => theirs.get(id)!.doc.state.global)));
  });

  it("adds to what is there, and touches just that", async () => {
    const { plan, answer } = await done("plan_work", { goals: [{ wbs: "wbs-1", description: "Test it", parent: "g-b" }] });
    expect(plan).toMatchObject({
      title: "Add goal “Test it” to “Knowledge Vault breakdown”, under goal “Build”",
      lines: [{ label: "New goal in “Knowledge Vault breakdown”", after: "Test it (under: Build)" }],
      touches: ["wbs-1"],
      basis: '{"wbs-1":"document 1, global 7"}',
    });
    expect(answer).toEqual({ text: ALL_THERE, documents: [{ id: "wbs-1", title: "Knowledge Vault breakdown" }] });
    expect(vault.breakdown().goals.map(({ description }) => description)).toEqual(["Ship the vault", "Design", "Build", "API", "Test it"]);
  });

  it("keeps new things of the same words apart, and guesses nothing", async () => {
    const deliverables = [{ scope: "scope-1", project: "proj-kv", title: "CSV export" }];
    const goals = [{ wbs: "wbs-1", description: "CSV export" }, { wbs: "wbs-1", description: "Ask three shops", parent: "CSV export" }];
    const roadmaps = [{ scope: "scope-1", title: "First half" }];
    const milestones = [{ roadmap: "First half", title: "Out", deliverables: ["CSV export"] }];
    const { answer } = await done("plan_work", { goals, deliverables, roadmaps, milestones });
    expect(answer.text).toBe(`${ALL_THERE} Still open: the deliverable “CSV export” has no owner, no goal that delivers it; the milestone “Out” has no date.`);
    const [parent, child] = vault.breakdown().goals.slice(-2);
    expect(child).toMatchObject({ description: "Ask three shops", parentId: parent.id });
    expect(vault.scope().roadmaps.at(-1)!.milestones[0].scope?.deliverables).toEqual([vault.scope().deliverables.at(-1)!.id]);

    await done("plan_work", { goals: [{ wbs: "wbs-1", description: "Test it", parent: "g-a" }, { wbs: "wbs-1", description: "Test it", parent: "g-b" }] });
    expect(vault.breakdown().goals.filter(({ description }) => description === "Test it").map(({ parentId }) => parentId)).toEqual(["g-a", "g-b"]);
    expect(await refusal("plan_work", { goals: [goals[0], goals[0], goals[1]] })).toBe("Goal 2: “CSV export” stands for more than one new thing. Give this goal a ref of its own.");
  });

  it("refuses in plain words what the model would, what would leave a loose end, and a budget", async () => {
    expect(await refusal("plan_work", { goals: [{ wbs: "wbs-1", description: "A", parent: "nobody" }] })).toBe("Goal 1: The vault would refuse it (“create goal”): Parent goal not found.");
    expect(await refusal("plan_work", { goals: [{ wbs: "scope-2", description: "A" }] })).toBe("Goal 1: Wbs scope-2 is not a work breakdown in this vault.");
    expect(await refusal("plan_work", { breakdowns: [{ name: "Another", scope: "scope-1", project: "proj-kv" }] })).toBe(
      "Work breakdown 1: project “Knowledge Vault” already has a work breakdown. Put the goals into that one.",
    );
    expect(await refusal("plan_work", { projects: [{ scope: "scope-1", code: "X", title: "Export", budget: 100 }] })).toContain("belongs to “Change budgets”");
    expect(await refusal("plan_work", { scopes: [{ title: "New scope" }] })).toContain("is a placeholder, not a name");
    expect(await refusal("plan_work", { deliverables: [{ scope: "scope-1", project: "proj-kv", title: "A", status: "READY" }] })).toMatch(/^Deliverable 1: “edit deliverable” input refused — status: [^{]*$/);
    expect(await refusal("plan_work", { operations: [{ document: "wbs-1", type: "DELETE_GOAL", input: '{"id":"g-b"}' }] })).toBe(
      "Operation 1: “delete goal” can't be done with “Plan new work”. It belongs to “Remove work”.",
    );
    expect(await refusal("plan_work", {})).toBe("It says nothing that is to change.");
    expect(vault.writes).toEqual([]);
  });

  it("doesn't fill a card that nobody can look through", async () => {
    const roadmaps = Array.from({ length: 31 }, (_, n) => ({ scope: "scope-1", ref: `new:r${n}`, title: `Roadmap ${n}` }));
    const milestones = roadmaps.map(({ ref }, n) => ({ roadmap: ref, ref: `new:m${n}`, title: `Reached ${n}` }));
    expect(await refusal("plan_work", { roadmaps, milestones })).toBe("That is too much to look through at once (32 points). Do it in parts.");
  });
});

describe("updating work", () => {
  it("tells before and after of each thing, also of what goes along, and does it", async () => {
    const { plan, answer } = await done("update_work", {
      goals: [{ wbs: "wbs-1", goal: "design", status: "COMPLETED", outcome: "Drawn", assignee: "Bob", note: "Looks good" }],
      deliverables: [{ scope: "scope-1", deliverable: "Search", percent: 40, owner: "alice" }],
      milestones: [{ scope: "scope-1", milestone: "M1", target: "2027-02-01", coordinator: "Carol" }],
    });
    expect(plan.lines).toEqual([
      { label: "New note on goal “Design”", after: "Looks good" },
      { label: "Goal “Design”: status", before: "To do", after: "Completed" },
      { label: "Goal “Design”: worked on by", before: "(empty)", after: "Bob" },
      { label: "Goal “Design”: outcome", before: "(empty)", after: "Drawn" },
      { label: "New person in “Powerhouse 2026”", after: "Carol" },
      { label: "Deliverable “Search”: owner", before: "(empty)", after: "Alice" },
      { label: "Deliverable “Search”: status", before: "Draft", after: "In progress" },
      { label: "Deliverable “Search”: progress", before: "0 %", after: "40 %" },
      { label: "Milestone “M1 Beta”: date", before: "(empty)", after: "2027-02-01" },
      { label: "Milestone “M1 Beta”: coordinated by", before: "(empty)", after: "Carol" },
      { label: "Author of the note", after: "Whoever asked for it, through this bot" },
    ]);
    expect(plan.touches).toEqual(["scope-1", "wbs-1"]);
    expect(answer.text).toBe(ALL_THERE);
    expect(vault.breakdown().goals[1].notes).toEqual([expect.objectContaining({ note: "Looks good", author: "Tom Reed, through Nova" })]);
    expect(vault.scope().roadmaps[0].milestones[0]).toMatchObject({ deliveryTarget: "2027-02-01", coordinators: [vault.scope().contributors[1].id] });
    // Each document in one go.
    expect(vault.writes).toHaveLength(2);
  });

  it("says that a deliverable stays open when the goal that delivers it is done", async () => {
    await done("update_work", { operations: [{ document: "scope-1", type: "LINK_DELIVERABLE_GOAL", input: '{"deliverableId":"del-1","goalRef":"g-a"}' }] });
    const goals = [{ wbs: "wbs-1", goal: "Design", status: "COMPLETED", outcome: "Drawn" }];
    const { plan, answer } = await done("update_work", { goals });
    expect(plan.touches).toEqual(["wbs-1"]);
    expect(answer.text).toBe(`${ALL_THERE} Still open: the goal “Design” is done, but the deliverable “Search” isn't marked as delivered.`);
    await done("update_work", { goals: [{ ...goals[0], status: "IN_PROGRESS", outcome: undefined }] });
    const both = await planned("update_work", { goals, deliverables: [{ scope: "scope-1", deliverable: "Search", percent: 100 }] });
    expect(both.lines.map(({ label }) => label)).not.toContain("Still open after this");
  });

  it("takes operations for what has no field, and shows an order", async () => {
    const { plan } = await done("update_work", { operations: [{ document: "wbs-1", type: "REORDER", input: '{"id":"g-b","parentId":"g-root","insertBefore":"g-a"}' }] });
    expect(plan.lines).toEqual([
      { label: "Order of the goals in “Knowledge Vault breakdown”", before: "Ship the vault\n  Design\n  Build\n    API", after: "Ship the vault\n  Build\n    API\n  Design" },
    ]);
    expect(vault.breakdown().goals.map(({ id }) => id)).toEqual(["g-root", "g-b", "g-b1", "g-a"]);
  });

  it("links a breakdown and its project on both sides, and unlinks both", async () => {
    vault = new Switchboard(loadedWorkDocs());
    await done("update_work", { breakdowns: [{ wbs: "wbs-1", scope: "scope-1", project: "KV" }] });
    expect(vault.scope().projects[0].wbsRef).toBe("wbs-1");
    expect(vault.breakdown()).toMatchObject({ sowRef: "scope-1", sowProjectId: "proj-kv" });
    await done("update_work", { breakdowns: [{ wbs: "wbs-1", unlink: true }] });
    expect(vault.scope().projects[0].wbsRef).toBeNull();
    expect(vault.breakdown()).toMatchObject({ sowRef: null, sowProjectId: null });
  });

  it("refuses what the reducers would silently do nothing with, or store without a sense", async () => {
    const goal = { wbs: "wbs-1", goal: "Design" };
    expect(await refusal("update_work", { goals: [{ ...goal, status: "BLOCKED" }] })).toBe("Goal 1: A blocked goal needs the reason (blockReason).");
    expect(await refusal("update_work", { goals: [{ ...goal, status: "TODO", blockReason: "Waits" }] })).toContain("only kept with the status BLOCKED");
    expect(await refusal("update_work", { goals: [{ ...goal, status: "TODO" }] })).toBe("Goal 1: nothing would be different. It is like that already, or what is meant isn't there.");
    expect(await refusal("update_work", { goals: [goal, { wbs: "wbs-1", goal: "Dance", status: "TODO" }] })).toBe(
      "Goal 1: It says nothing that is to change. Goal 2: There is no goal “Dance” in “Knowledge Vault breakdown”.",
    );
    const operation = (type: string, input: object) => refusal("update_work", { operations: [{ document: "scope-1", type, input: JSON.stringify(input) }] });
    expect(await operation("EDIT_KEY_RESULT", { id: "kr", deliverableId: "del-1", title: "A" })).toContain("nothing would be different");
    expect(await operation("UPDATE_PROJECT_OWNER", { id: "proj-kv", projectOwner: "Bob" })).toBe("Operation 1: “Bob” isn't one of the people of this scope.");
    expect(await operation("LINK_DELIVERABLE_GOAL", { deliverableId: "del-1", goalRef: "g-x" })).toContain("There is no such goal");
    expect(await operation("ADD_PROJECT_KNOWLEDGE_REF", { projectId: "proj-kv", ref: "note-2" })).toBe("Operation 1: The vault has no such note or map.");
    expect(await operation("LINK_PROJECT_WBS", { projectId: "proj-kv", wbsRef: null })).toContain("sets both sides");
    expect(await operation("UPDATE_PROJECT", { id: "proj-kv", budget: 5 })).toContain("It belongs to “Change budgets”");
    expect(await operation("UPDATE_PROJECT", { id: "proj-kv", budget: 5, title: "KV" })).toContain("apart from the rest");
    expect(await refusal("update_work", { deliverables: [{ scope: "scope-1", deliverable: "Search", percent: 140 }] })).toContain("Percentage must be between 0 and 100");
    expect(await refusal("update_work", { goals: [{ wbs: "note-1", goal: "A", status: "TODO" }] })).toBe("Goal 1: There is no work breakdown with the id “note-1” in this vault.");
  });

  it("says that a goal's link and a cited note are what they are called", async () => {
    const plan = await planned("update_work", {
      operations: [
        { document: "scope-1", type: "LINK_DELIVERABLE_GOAL", input: '{"deliverableId":"del-1","goalRef":"g-a"}' },
        { document: "scope-1", type: "ADD_PROJECT_KNOWLEDGE_REF", input: '{"projectId":"proj-kv","ref":"note-1"}' },
      ],
    });
    expect(plan.lines).toEqual([
      { label: "Project “KV Knowledge Vault”: notes and maps", before: "(empty)", after: "a-note" },
      { label: "Deliverable “Search”: goal", before: "(empty)", after: "Design" },
    ]);
  });
});

describe("changing budgets", () => {
  it("shows the amounts and what follows from them", async () => {
    const { plan, answer } = await done("change_budgets", {
      projects: [{ scope: "scope-1", project: "KV", spent: 150 }],
      deliverables: [{ scope: "scope-1", deliverable: "Search", quantity: 10, unitCost: 50, margin: 10 }],
    });
    expect(plan.lines).toEqual([
      { label: "Project “KV Knowledge Vault”: budget", before: "0", after: "550" },
      { label: "Project “KV Knowledge Vault”: spent", before: "0", after: "150" },
      { label: "Deliverable “Search”: costs", before: "(empty)", after: "10 hours at 50, margin 10 % (fixed)" },
    ]);
    expect(answer.text).toBe(ALL_THERE);
  });

  it("lets another project pay, and takes the deliverable from the first", async () => {
    await done("plan_work", { projects: [{ scope: "scope-1", code: "EXP", title: "Export" }] });
    await done("change_budgets", { deliverables: [{ scope: "scope-1", deliverable: "Search", paidBy: "EXP" }] });
    expect(vault.scope().projects.map(({ scope }) => scope?.deliverables)).toEqual([["del-2"], ["del-1"]]);
    expect(vault.scope().deliverables[0].budgetAnchor?.project).toBe(vault.scope().projects[1].id);
  });
});

describe("removing work", () => {
  it("shows all that goes along, and unlinks what stays", async () => {
    const { plan, answer } = await done("remove_work", { projects: [{ scope: "scope-1", project: "KV" }] });
    expect(plan.lines).toEqual([
      { label: "Work breakdown “Knowledge Vault breakdown”: delivers a project of", before: "Powerhouse 2026", after: "(empty)" },
      { label: "Project removed in “Powerhouse 2026”", before: "KV Knowledge Vault (owner: Alice; budget type: OPEX; currency: USD; work breakdown: Knowledge Vault breakdown)", after: "removed" },
      { label: "2 deliverables removed in project “KV Knowledge Vault”", before: "Search\nChat", after: "removed" },
    ]);
    expect(answer.text).toBe(ALL_THERE);
    expect(vault.scope()).toMatchObject({ projects: [], deliverables: [] });
    expect(vault.breakdown().sowRef).toBeNull();
  });

  it("deletes whole documents last, and its links before", async () => {
    const { plan, answer } = await done("remove_work", { documents: [{ document: "wbs-1" }] });
    expect(plan.lines.at(-1)).toEqual({
      label: "The whole work breakdown is deleted",
      before: "Knowledge Vault breakdown\n4 goals:\nShip the vault\n  – Design\n  – Build\n    – API",
      after: "deleted, with everything in it",
    });
    expect(plan.touches).toEqual(["scope-1", "wbs-1"]);
    expect(vault.writes).toEqual(["LINK_PROJECT_WBS on powerhouse-2026", "delete Knowledge Vault breakdown"]);
    expect(answer).toEqual({ text: ALL_THERE, documents: [{ id: "scope-1", title: "Powerhouse 2026" }] });
  });

  it("removes a project together with its breakdown", async () => {
    const { answer } = await done("remove_work", { projects: [{ scope: "scope-1", project: "KV" }], documents: [{ document: "wbs-1" }] });
    expect(answer.text).toBe(ALL_THERE);
    expect(vault.docs.has("wbs-1")).toBe(false);
    expect(vault.scope().projects).toEqual([]);
  });

  it("never deletes anything but work", async () => {
    expect(await refusal("remove_work", { documents: [{ document: "note-1" }] })).toContain("Only a scope of work or a work breakdown can be deleted — “A note”");
  });
});

describe("running", () => {
  const goal = { goals: [{ wbs: "wbs-1", goal: "Design", status: "IN_PROGRESS" }] };

  it("does nothing once a document was changed or is gone", async () => {
    const plan = await planned("update_work", goal);
    vault.docs.get("wbs-1")!.revision++;
    await expect(run("update_work", plan)).rejects.toThrow("Nothing was changed. “Knowledge Vault breakdown” was changed in the meantime.");
    vault.docs.delete("wbs-1");
    await expect(run("update_work", plan)).rejects.toThrow("Nothing was changed. “Knowledge Vault breakdown” is no longer there.");
    expect(vault.writes).toEqual([]);
  });

  it.each(["v2-required", "legacy"])("makes nothing twice for one change, and something of its own for another (%s ids)", async (signaturePolicy) => {
    vault.signaturePolicy = signaturePolicy;
    const plan = await planned("plan_work", { scopes: [{ title: "Operations 2027" }] });
    await run("plan_work", plan);
    const { size } = vault.docs;
    await expect(run("plan_work", plan)).rejects.toThrow("It isn't done twice.");
    expect(vault.docs.size).toBe(size);
    await run("plan_work", plan, "change-2");
    expect(vault.docs.size).toBe(size + 1);
  });

  const LINKED = { breakdowns: [{ ref: "new:plan", name: "Export plan", scope: "scope-1", project: "new:exp" }], projects: [{ scope: "scope-1", ref: "new:exp", code: "EXP", title: "Export" }], goals: [{ wbs: "new:plan", description: "Ship it" }] };

  it("takes away what it made if the start fails, so that nothing is left half done", async () => {
    const plan = await planned("plan_work", LINKED);
    vault.refuse = (write) => (write.startsWith("SET_SOW") ? "Forbidden" : null);
    await expect(run("plan_work", plan)).rejects.toThrow("Nothing was changed. The vault said: Forbidden");
    expect(vault.ofType(WBS_TYPE, "wbs-1")).toEqual([]);
    vault.refuse = (write) => (write.startsWith("SET_SOW") || write.startsWith("delete") ? "Forbidden" : null);
    await expect(run("plan_work", plan)).rejects.toThrow("this new document is unfinished: “Export plan”");
  });

  it("says how far it got if it stops in the middle", async () => {
    const plan = await planned("plan_work", LINKED);
    vault.refuse = (write) => (write.endsWith("powerhouse-2026") ? "Forbidden" : null);
    const error = await run("plan_work", plan).catch((reason: unknown) => reason);
    expect(error).toMatchObject({
      message: "Only a part was done. Done: “Export plan” is new. Not done: the changes in “Powerhouse 2026”. The vault said: Forbidden",
      documents: [expect.objectContaining({ title: "Export plan" }), { id: "scope-1", title: "Powerhouse 2026" }],
    });
  });

  it("believes the vault and not the error, if it was stored after all", async () => {
    const plan = await planned("update_work", goal);
    const { change } = vault;
    vault.change = async (...write) => {
      await change(...write);
      throw new Error("no answer in time");
    };
    expect((await run("update_work", plan)).text).toBe(ALL_THERE);
  });

  it("tells when the vault holds something else afterwards", async () => {
    const plan = await planned("update_work", goal);
    const { change } = vault;
    vault.change = async (...write) => {
      const answer = await change(...write);
      vault.breakdown().goals[1].assignee = "Mallory";
      return answer;
    };
    expect((await run("update_work", plan)).text).toContain("isn't as it was shown: “Knowledge Vault breakdown”");
  });

  it("notices a step that was refused although its job went well", async () => {
    const plan = await planned("update_work", goal);
    vault.change = () => Promise.resolve({ executeBatch: { jobs: [{ job: { status: "READ_READY", error: null, result: { actions: [{ kind: "reducer-error", message: "Goal not found" }] } } }] } });
    await expect(run("update_work", plan)).rejects.toThrow("Nothing was changed. The vault said: Goal not found");
  });
});
