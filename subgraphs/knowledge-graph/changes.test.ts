/** What a bot may change in the vault: planned without a write, run once, wholly or not at all. */
import { beforeEach, describe, expect, it } from "vitest";
import { deriveDocumentId, type Action, type PHDocument } from "document-model";
import { KnowledgeNoteV2 } from "../../document-models/knowledge-note/family.js";
import { PipelineQueueV2 } from "../../document-models/pipeline-queue/family.js";
import { SourceV2 } from "../../document-models/source/family.js";
import { assistant } from "./assistant.js";
import { saveNote } from "./changes-notes.js";
import { queueSource } from "./changes-queue.js";
import { addSource } from "./changes-sources.js";
import type { ChangeContext, DriveNode } from "./changes-write.js";
import { MOST_OF_AN_ANSWER, planFrom } from "./power-chat-limits.fixture.js";

const NOW = Date.parse("2026-12-26T12:00:00.000Z");
const MODELS = { "bai/source": SourceV2, "bai/knowledge-note": KnowledgeNoteV2, "bai/pipeline-queue": PipelineQueueV2 };
type Edge = { sourceId: string; targetId: string; relationshipType: string; metadata?: { reason: string; confidence?: string } };

/** A Switchboard with one vault in it: the real reducers, and a drive that is only its nodes. */
function vault() {
  const folder = (id: string, name: string, parentFolder: string | null = null): DriveNode => ({ id, name, kind: "folder", parentFolder });
  const file = (id: string, name: string, documentType: string, parentFolder: string): DriveNode => ({ id, name, kind: "file", documentType, parentFolder });
  let nodes = [
    folder("f-sources", "sources"),
    folder("f-talks", "Talks", "f-sources"),
    folder("f-knowledge", "knowledge"),
    folder("f-notes", "notes", "f-knowledge"),
    file("queue-1", "PipelineQueue", "bai/pipeline-queue", "f-knowledge"),
    file("map-1", "Exports", "bai/moc", "f-knowledge"),
    file("note-1", "a-slug", "bai/knowledge-note", "f-notes"),
    file("source-1", "The meeting", "bai/source", "f-sources"),
  ];
  const documents = new Map<string, PHDocument>();
  const edges: Edge[] = [];
  const everMade = new Set<string>();
  const add = (id: string, type: keyof typeof MODELS, title?: string) => {
    const made = MODELS[type].utils.createDocument() as unknown as PHDocument;
    if (title) (made.state as unknown as { global: { title: string } }).global.title = title;
    documents.set(id, made);
  };
  add("queue-1", "bai/pipeline-queue");
  add("note-1", "bai/knowledge-note", "Shops export on Fridays");
  add("source-1", "bai/source", "The meeting");
  const revisions = new Map<string, number>();

  const mutations: string[] = [];
  /** Fails the mutation with this number: before it is done, or after, when only the answer is lost. */
  let breaks: { at: number; after: boolean; why: string } | null = null;

  const applied = (job: { documentIdOrSlug: string; actions: Action[] }): string | null => {
    for (const { type, input } of job.actions as unknown as { type: string; input: Record<string, string> }[]) {
      if (type === "ADD_FOLDER") nodes = [...nodes, folder(input.id, input.name, input.parentFolder)];
      else if (type === "DELETE_NODE") nodes = nodes.filter((n) => n.id !== input.id);
      else if (type === "MOVE_NODE") nodes = nodes.map((n) => (n.id === input.srcFolder ? { ...n, parentFolder: input.targetParentFolder } : n));
      else if (type === "ADD_RELATIONSHIP") edges.push(input as unknown as Edge);
      else {
        const doc = documents.get(job.documentIdOrSlug);
        if (!doc) return "not found";
        const model = MODELS[doc.header.documentType as keyof typeof MODELS];
        const next = (model.reducer as unknown as (d: PHDocument, a: unknown) => PHDocument)(doc, job.actions.find((a) => a.type === type && a.input === input));
        const error = next.operations.global.at(-1)?.error;
        if (error) return error;
        documents.set(job.documentIdOrSlug, next);
      }
    }
    return null;
  };

  const mutate = (mutation: string, variables: Record<string, unknown>): Record<string, unknown> => {
    if (mutation.includes("createDocument")) {
      const document = variables.document as PHDocument;
      const { id, name, documentType } = document.header;
      if (everMade.has(id)) throw new Error(`A document with id "${id}" already exists; choose another.`);
      everMade.add(id);
      documents.set(id, document);
      nodes = [...nodes, { id, name, kind: "file", documentType, parentFolder: null }];
      return { createDocument: { id } };
    }
    if (mutation.includes("deleteDocument")) {
      documents.delete(variables.id as string);
      nodes = nodes.filter((n) => n.id !== variables.id);
      return { deleteDocument: true };
    }
    const [job] = variables.jobs as { documentIdOrSlug: string; actions: Action[] }[];
    const message = applied(job);
    return { executeBatch: { jobs: [{ job: { status: "READ_READY", result: { allApplied: !message, actions: [{ message }] } } }] } };
  };

  const ctx = (changeId = "change-1", over: Partial<ChangeContext> = {}): ChangeContext => ({
    driveId: "drive-1",
    now: NOW,
    signal: new AbortController().signal,
    memory: new Map(),
    names: () => Promise.resolve(new Map()),
    ask: (_, query, variables = {}) => {
      const id = variables.id as string;
      if (id === "drive-1") return Promise.resolve({ document: { document: { id, state: { global: { nodes } } } } });
      const doc = documents.get(id);
      const node = nodes.find((n) => n.id === id);
      if (!doc && !node) return Promise.reject(new Error("Document not found"));
      expect(query).not.toContain("mutation");
      return Promise.resolve({
        document: {
          document: {
            id,
            name: node?.name,
            state: doc?.state ?? { global: { title: node?.name } },
            revisionsList: [{ scope: "document", revision: edges.length }, { scope: "global", revision: revisions.get(id) ?? 1 }],
          },
        },
      });
    },
    change: (_, mutation, variables = {}) => {
      const isBroken = breaks !== null && mutations.length === breaks.at;
      mutations.push(/mutation (\w+)/.exec(mutation)?.[1] ?? "");
      const fail = () => Promise.reject(new Error(breaks!.why));
      if (isBroken && !breaks!.after) return fail();
      try {
        const answer = mutate(mutation, variables);
        return isBroken ? fail() : Promise.resolve(answer);
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)));
      }
    },
    by: { bot: "Nova", owner: "Ada", asker: "Tom", decided: "Ada" },
    changeId,
    ...over,
  });
  return {
    ctx,
    mutations,
    edges,
    nodes: () => nodes,
    state: (id: string) => (documents.get(id)!.state as unknown as { global: Record<string, unknown> }).global,
    header: (id: string) => documents.get(id)!.header,
    breakAt: (at: number, after = false, why = "Conflict") => (breaks = { at, after, why }),
    edit: (id: string) => revisions.set(id, 2),
    remove: (id: string) => (nodes = nodes.filter((n) => n.id !== id)),
    put: (node: DriveNode) => (nodes = [...nodes, node]),
  };
}

let v: ReturnType<typeof vault>;
beforeEach(() => {
  v = vault();
});

const SOURCE = { title: "Three talks", content: "The CSV has to open in Excel.", type: "CONVERSATION", author: "Mira", url: "https://example.org/a", published: "2026-12-20" };
const NOTE = {
  claim: "Shops want the CSV export first.",
  description: "Three shops asked for it in one week.",
  content: "They asked for it, as [[source-1]] says.",
  kind: "OBSERVATION",
  topics: ["export", "Export", "shops"],
  rests_on: ["source-1", "note-1"],
  because: ["Three shops ask for the export in this meeting.", "It says when the shops need their export."],
  confidence: ["grounded", "speculative"],
};
const kept = <T>(todo: T): T => JSON.parse(JSON.stringify(todo)) as T;
const valueOf = (plan: { lines: { label: string; after: string }[] }, label: string) => plan.lines.find((l) => l.label === label)?.after;

describe("what the vault offers to change", () => {
  it("is adding or queuing a source and saving a note, none of which takes anything away", () => {
    const own = assistant.changes.filter((c) => c === addSource || c === queueSource || c === saveNote);
    expect(own.map((c) => [c.name, c.careful])).toEqual([["add_source", false], ["queue_source", false], ["save_note", false]]);
    for (const c of own) {
      expect(c.label.length).toBeLessThanOrEqual(60);
      expect(c.about.length).toBeLessThanOrEqual(200);
    }
  });
});

describe("adding a source", () => {
  it("is planned without a write, and says everything that will be kept", async () => {
    const plan = await addSource.plan(SOURCE, v.ctx());
    expect(v.mutations).toEqual([]);
    expect(plan.title).toBe("Add the source “Three talks”");
    expect(Object.fromEntries(plan.lines.map((l) => [l.label, l.after]))).toEqual({
      Title: "Three talks",
      Type: "Conversation",
      Author: "Mira",
      Address: "https://example.org/a",
      Published: "2026-12-20",
      Folder: "Sources",
      Processing: "Goes into the vault's queue, to be turned into notes",
      Text: SOURCE.content,
    });
    expect(plan.touches).toEqual(["drive-1", "queue-1"]);
  });

  it("makes what was planned, in its folder and in the queue, and the vault says who did it", async () => {
    const { todo } = await addSource.plan({ ...SOURCE, folder: "talks" }, v.ctx());
    const { text, documents } = await addSource.run(kept(todo), v.ctx());
    const [{ id }] = documents;
    expect(text).toBe(
      "The source “Three talks” is in the vault and in the queue to be turned into notes. It has no notes yet: they come once the queue is worked through, which can take a while and can fail.",
    );
    expect(v.nodes().find((n) => n.id === id)).toMatchObject({ name: "Three talks", parentFolder: "f-talks" });
    expect(v.state(id)).toMatchObject({
      title: "Three talks",
      content: SOURCE.content,
      sourceType: "CONVERSATION",
      status: "EXTRACTING",
      createdBy: "Nova (bot), for Tom, allowed by Ada",
      provenance: { author: "Mira", url: "https://example.org/a", publishedAt: "2026-12-20T00:00:00.000Z" },
    });
    expect(v.state("queue-1").tasks).toMatchObject([{ taskType: "claim", documentRef: id, status: "PENDING", target: "Three talks" }]);
  });

  it("has an id that follows from its header, as the reactor demands, and the same one in a second run", async () => {
    const { todo } = await addSource.plan(SOURCE, v.ctx());
    const [{ id }] = (await addSource.run(kept(todo), v.ctx())).documents;
    const { documentType, createdAtUtcIso, sig, protocolVersions } = v.header(id);
    expect(deriveDocumentId({ documentType, createdAtUtcIso, nonce: sig.nonce, protocolVersions: protocolVersions! })).toBe(id);
    const before = v.nodes();
    await expect(addSource.run(kept(todo), v.ctx("change-1", { now: NOW + 60_000 }))).rejects.toThrow("This was tried before.");
    expect(v.nodes()).toEqual(before);
    expect(v.state(id).title).toBe("Three talks");
    expect(v.state("queue-1").tasks).toHaveLength(1);
    expect((await addSource.run(kept(todo), v.ctx("change-2"))).documents[0].id).not.toBe(id);
  });

  it("can be kept without the queue, which then isn't touched", async () => {
    const plan = await addSource.plan({ ...SOURCE, process: false }, v.ctx());
    expect(plan.touches).toEqual(["drive-1"]);
    const [{ id }] = (await addSource.run(kept(plan.todo), v.ctx())).documents;
    expect(v.state(id).status).toBe("INBOX");
    expect(v.state("queue-1").tasks).toEqual([]);
  });

  it("makes a folder that isn't there, and says so before", async () => {
    const plan = await addSource.plan({ ...SOURCE, folder: "Interviews" }, v.ctx());
    expect(valueOf(plan, "Folder")).toBe("Sources / Interviews (new folder)");
    const [{ id }] = (await addSource.run(kept(plan.todo), v.ctx())).documents;
    const made = v.nodes().find((n) => n.name === "Interviews");
    expect(made?.parentFolder).toBe("f-sources");
    expect(v.nodes().find((n) => n.id === id)?.parentFolder).toBe(made?.id);
  });

  it("asks which folder when several have the name, and never leaves the sources", async () => {
    v.put({ id: "f-old", name: "old", kind: "folder", parentFolder: "f-sources" });
    v.put({ id: "f-may", name: "May", kind: "folder", parentFolder: "f-old" });
    v.put({ id: "f-may-2", name: "May", kind: "folder", parentFolder: "f-talks" });
    await expect(addSource.plan({ ...SOURCE, folder: "may" }, v.ctx())).rejects.toThrow("Sources / old / May, Sources / Talks / May. Say which one");
    expect((await addSource.plan({ ...SOURCE, folder: "talks/may" }, v.ctx())).todo.folderId).toBe("f-may-2");
    expect(valueOf(await addSource.plan({ ...SOURCE, folder: "Sources/Talks" }, v.ctx()), "Folder")).toBe("Sources / Talks");
    expect(valueOf(await addSource.plan({ ...SOURCE, folder: "notes" }, v.ctx()), "Folder")).toContain("(new folder)");
    await expect(addSource.plan({ ...SOURCE, folder: "../knowledge" }, v.ctx())).rejects.toThrow("There is no folder");
  });

  it("has another basis once the vault has a source with this title", async () => {
    const plan = await addSource.plan(SOURCE, v.ctx());
    expect((await addSource.plan(SOURCE, v.ctx("other", { now: NOW + 5_000 }))).basis).toBe(plan.basis);
    await addSource.run(kept(plan.todo), v.ctx());
    const again = await addSource.plan(SOURCE, v.ctx());
    expect(again.basis).not.toBe(plan.basis);
    expect(valueOf(again, "Already there")).toContain("adds another one");
  });

  it("shows a long text in parts, and how much of it has no room", async () => {
    const plan = await addSource.plan({ ...SOURCE, content: "a".repeat(5_000) }, v.ctx());
    expect(plan.lines.filter((l) => l.label.startsWith("Text")).map((l) => l.after.length)).toEqual([2_000, 2_000, 1_000]);
    const long = await addSource.plan({ ...SOURCE, content: "a".repeat(100_000) }, v.ctx());
    expect(long.lines).toHaveLength(30);
    const shown = long.lines.filter((l) => l.label.startsWith("Text")).reduce((sum, l) => sum + l.after.length, 0);
    expect(valueOf(long, "Not shown here")).toBe(`${100_000 - shown} more letters of the text`);
  });

  it.each([
    [{ title: " " }, "needs a title"],
    [{ content: "" }, "There is no text to keep"],
    [{ type: "TWEET" }, "no sources of the type"],
    [{ published: "2026-02-30" }, "is not a date"],
    [{ published: "last week" }, "is not a date"],
    [{ url: "javascript:alert(1)" }, "is not a web address"],
    [{ content: "one\\ntwo" }, "written out"],
    [{ content: "a".repeat(200_000) }, "too long"],
  ])("refuses %j in a plain sentence", async (wrong, says) => {
    await expect(addSource.plan({ ...SOURCE, ...wrong }, v.ctx())).rejects.toThrow(says);
  });

  it("says that a vault nobody has opened yet isn't set up", async () => {
    v.remove("f-sources");
    await expect(addSource.plan(SOURCE, v.ctx())).rejects.toThrow("Open it in its app once");
  });
});

/** The queue, as others leave it. */
const work = (type: string, input: Record<string, unknown>) =>
  v.ctx().change(null, "mutation Work", { jobs: [{ documentIdOrSlug: "queue-1", actions: [{ id: type, type, input, scope: "global", timestampUtcMs: new Date(NOW).toISOString() }] }] });
const HOUR = 3_600_000;
const ago = (hours: number) => new Date(NOW - hours * HOUR).toISOString();
const waits = (id: string, documentRef: string, hours: number) => work("ADD_TASK", { id, taskType: "claim", target: "Some text", documentRef, createdAt: ago(hours) });

describe("the queue", () => {
  it("is said to stand still in the answer when nothing works through it", async () => {
    await waits("t-1", "elsewhere", 72);
    const plan = await addSource.plan(SOURCE, v.ctx());
    const { text } = await addSource.run(kept(plan.todo), v.ctx());
    expect(text).toContain("Nothing has worked through the queue so far, and one source waits there. Somebody who looks after the vault has to see to that.");
  });

  it("isn't while something works on it, however long others wait", async () => {
    await waits("t-1", "elsewhere", 72);
    await waits("t-2", "elsewhere-2", 72);
    await work("ASSIGN_TASK", { taskId: "t-2", assignedTo: "app", updatedAt: ago(1) });
    const { todo } = await addSource.plan(SOURCE, v.ctx());
    expect((await addSource.run(kept(todo), v.ctx())).text).not.toContain("Nothing has worked");
  });

  // Power Chat plans again at the click, and carries out only what still looks the same.
  it("moves on without making a waiting card invalid", async () => {
    const cards = async (now = NOW) => {
      const plans = [await addSource.plan(SOURCE, v.ctx("change-1", { now })), await queueSource.plan({ source: "source-1" }, v.ctx("change-2", { now }))];
      return plans.map(({ title, lines, touches, basis }) => ({ title, lines, touches, basis }));
    };
    const before = await cards();
    await waits("t-1", "elsewhere", 1);
    expect(await cards()).toEqual(before);
    expect(await cards(NOW + 5 * 3_600_000)).toEqual(before);
    await work("ASSIGN_TASK", { taskId: "t-1", assignedTo: "app", updatedAt: ago(0) });
    expect(await cards(NOW + 48 * 3_600_000)).toEqual(before);
  });

  it("takes a source that failed again, once, and doesn't promise notes", async () => {
    await waits("t-1", "source-1", 5);
    await work("FAIL_TASK", { taskId: "t-1", reason: "no AI", updatedAt: ago(4) });
    const plan = await queueSource.plan({ source: "source-1" }, v.ctx());
    expect(valueOf(plan, "So far")).toBe("The last try to turn it into notes failed (2026-12-26)");
    expect(plan.touches).toEqual(["source-1", "queue-1"]);
    const { text } = await queueSource.run(kept(plan.todo), v.ctx());
    expect(text).toContain("It has no notes yet");
    expect(v.state("source-1").status).toBe("EXTRACTING");
    expect(v.state("queue-1").tasks).toMatchObject([{ status: "FAILED" }, { status: "PENDING", documentRef: "source-1" }]);
    await expect(queueSource.run(kept(plan.todo), v.ctx("change-2"))).rejects.toThrow("in the queue already");
    await expect(queueSource.plan({ source: "source-1" }, v.ctx())).rejects.toThrow("in the queue already, since 2026-12-26");
    expect(v.state("queue-1").tasks).toHaveLength(2);
  });

  it("tells afterwards how it went on, until it is over or takes long", async () => {
    const { todo } = await queueSource.plan({ source: "source-1" }, v.ctx());
    const { follow } = await queueSource.run(kept(todo), v.ctx());
    const look = (minutes = 1) => queueSource.follow(kept(follow), v.ctx("change-1", { now: NOW + minutes * 60_000 }));
    expect(await look()).toMatchObject({ state: "WAITING", text: expect.stringContaining("waits in the queue") });
    const [{ id: taskId }] = v.state("queue-1").tasks as { id: string }[];
    await work("ASSIGN_TASK", { taskId, assignedTo: "app", updatedAt: ago(0) });
    expect(await look()).toMatchObject({ state: "WAITING", text: expect.stringContaining("is being turned into notes") });
    // A queue that takes long is no failure.
    expect(await look(14)).toMatchObject({ state: "WELL", text: expect.stringContaining("which can take a while") });
    await work("FAIL_TASK", { taskId, reason: "no AI", updatedAt: ago(0) });
    expect(await look()).toMatchObject({ state: "STUCK", text: expect.stringMatching(/is in the vault, but .* failed/) });
    await waits("t-2", "source-1", -1);
    await work("COMPLETE_TASK", { taskId: "t-2", updatedAt: ago(0) });
    expect(await look()).toMatchObject({ state: "WELL", text: expect.stringContaining("without a note") });
  });

  it("doesn't wait for a queue that nothing works through", async () => {
    await waits("t-1", "elsewhere", 72);
    const { todo } = await addSource.plan(SOURCE, v.ctx());
    const { follow } = await addSource.run(kept(todo), v.ctx());
    expect(await addSource.follow(kept(follow), v.ctx())).toMatchObject({ state: "WELL", text: expect.stringContaining("Nothing has worked through the queue") });
    const only = await addSource.plan({ ...SOURCE, title: "Kept", process: false }, v.ctx("change-3"));
    expect(await addSource.run(kept(only.todo), v.ctx("change-3"))).not.toHaveProperty("follow");
  });

  it("refuses what isn't a source, and one that is blocked", async () => {
    await expect(queueSource.plan({ source: "note-1" }, v.ctx())).rejects.toThrow("isn't a source of this vault");
    await waits("t-1", "source-1", 5);
    await work("BLOCK_TASK", { taskId: "t-1", reason: "x", updatedAt: ago(4) });
    await expect(queueSource.plan({ source: "source-1" }, v.ctx())).rejects.toThrow("is blocked in the queue");
  });
});

describe("the longest texts", () => {
  const title = "Shops want the export first ".repeat(11).slice(0, 299).trim();

  it("fit a card and an answer that still says what is to do", async () => {
    v.put({ id: "map-2", name: "A map of everything ".repeat(15).trim(), kind: "file", documentType: "bai/moc", parentFolder: "f-knowledge" });
    await waits("t-1", "elsewhere", 72);
    const long = { ...SOURCE, title, content: "word ".repeat(15_000), description: "d".repeat(1_000), author: "a".repeat(1_000), url: `https://example.org/${"u".repeat(900)}` };
    const source = await addSource.plan(long, v.ctx());
    const note = await saveNote.plan({ ...NOTE, claim: title.slice(0, 199), map: "map-2" }, v.ctx("change-2"));
    for (const plan of [source, note]) planFrom(plan);
    const answers = [await addSource.run(kept(source.todo), v.ctx()), await saveNote.run(kept(note.todo), v.ctx("change-2"))];
    for (const { text } of answers) expect(text.length).toBeLessThanOrEqual(MOST_OF_AN_ANSWER);
    expect(answers[0].text).toMatch(/has to see to that\.$/);
  });
});

describe("a run that breaks", () => {
  // 0 makes the document, 1 fills it, 2 files it.
  it.each([
    [0, true],
    [1, false],
    [1, true],
    [2, false],
    [2, true],
  ])("at write %i (answer lost: %s) leaves neither the source nor its folder", async (at, after) => {
    const { todo } = await addSource.plan({ ...SOURCE, folder: "Interviews" }, v.ctx());
    const before = v.nodes();
    v.breakAt(at, after);
    await expect(addSource.run(kept(todo), v.ctx())).rejects.toThrow("The vault didn't take it. Nothing was added.");
    expect(v.nodes()).toEqual(before);
    expect(v.state("queue-1").tasks).toEqual([]);
  });

  it("says when the right is missing", async () => {
    const { todo } = await addSource.plan(SOURCE, v.ctx());
    v.breakAt(0, false, "Forbidden: insufficient permissions to write to this document");
    await expect(addSource.run(kept(todo), v.ctx())).rejects.toThrow("The bot's owner has no right to write there. Nothing was added.");
  });

  it("doesn't claim that nothing was added when nobody answered", async () => {
    const { todo } = await addSource.plan(SOURCE, v.ctx());
    v.breakAt(0, false, "no answer in time");
    await expect(addSource.run(kept(todo), v.ctx())).rejects.toThrow("may be in the vault");
  });

  it("says what may be left when it can't be deleted either", async () => {
    const { todo } = await addSource.plan(SOURCE, v.ctx());
    const ctx = v.ctx();
    const working = v.ctx();
    ctx.change = (s, mutation, variables) => (mutation.includes("createDocument") ? working.change(s, mutation, variables) : Promise.reject(new Error("gone")));
    await expect(addSource.run(kept(todo), ctx)).rejects.toThrow("an unfinished source “Three talks” may be in the vault");
  });

  it("keeps a whole source that couldn't be queued, and says so", async () => {
    const { todo } = await addSource.plan(SOURCE, v.ctx());
    v.breakAt(3);
    const { text, documents } = await addSource.run(kept(todo), v.ctx());
    expect(text).toContain("could not be queued");
    expect(v.state(documents[0].id)).toMatchObject({ status: "INBOX", content: SOURCE.content });
  });
});

describe("saving a note", () => {
  it("makes a draft with its reasons, by the bot, and approves nothing", async () => {
    const plan = await saveNote.plan({ ...NOTE, map: "map-1" }, v.ctx());
    expect(v.mutations).toEqual([]);
    expect(plan.touches).toEqual(["drive-1", "map-1"]);
    expect(plan.lines.filter((l) => l.label === "Rests on").map((l) => l.after)).toEqual([
      "The meeting: Three shops ask for the export in this meeting.",
      "Shops export on Fridays: It says when the shops need their export. (not read for this)",
    ]);
    const { text, documents } = await saveNote.run(kept(plan.todo), v.ctx());
    const [{ id }] = documents;
    expect(text).toBe("The note “Shops want the CSV export first” is in the vault as a draft, in the map “Exports”. People still have to submit it for review and approve it there.");
    expect(v.nodes().find((n) => n.id === id)).toMatchObject({ name: "shops-want-the-csv-export-first", parentFolder: "f-notes" });
    expect(v.state(id)).toMatchObject({
      status: "DRAFT",
      noteType: "OBSERVATION",
      content: "They asked for it, as [[The meeting]] says.",
      provenance: { author: "Nova (bot), for Tom, allowed by Ada", sourceOrigin: "SESSION_MINE", sessionId: "bot-change:change-1" },
    });
    expect((v.state(id).topics as { name: string }[]).map((t) => t.name)).toEqual(["export", "shops"]);
    expect(v.edges).toEqual([
      { sourceId: id, targetId: "source-1", relationshipType: "DERIVED_FROM", metadata: { reason: NOTE.because[0], confidence: "grounded" } },
      { sourceId: id, targetId: "note-1", relationshipType: "BUILDS_ON", metadata: { reason: NOTE.because[1], confidence: "speculative" } },
      { sourceId: "map-1", targetId: id, relationshipType: "CORE_IDEA" },
    ]);
  });

  it("says what is still missing, and that the vault has such a note", async () => {
    const thin = { ...NOTE, rests_on: ["source-1"], because: [NOTE.because[0]], confidence: ["grounded"] };
    const plan = await saveNote.plan(thin, v.ctx());
    const { text } = await saveNote.run(kept(plan.todo), v.ctx());
    expect(text).toContain("fewer than two links");
    expect(text).toContain("in no map yet");
    const again = await saveNote.plan(thin, v.ctx());
    expect(valueOf(again, "Already there")).toContain("has a note with this claim");
    expect(again.basis).not.toBe(plan.basis);
  });

  it("carries out what was planned before links said how sure they are", async () => {
    const { todo } = await saveNote.plan(NOTE, v.ctx());
    const old = kept(todo);
    for (const link of old.links) delete link.confidence;
    await saveNote.run(old, v.ctx());
    expect(v.edges[0].metadata).toEqual({ reason: NOTE.because[0] });
  });

  it("has another basis once a document it rests on was edited, not when only a link was added", async () => {
    const { basis } = await saveNote.plan(NOTE, v.ctx());
    v.edges.push({ sourceId: "map-1", targetId: "note-1", relationshipType: "CORE_IDEA" });
    expect((await saveNote.plan(NOTE, v.ctx())).basis).toBe(basis);
    v.edit("note-1");
    expect((await saveNote.plan(NOTE, v.ctx())).basis).not.toBe(basis);
  });

  it("is not kept without its links, but without its place in a map", async () => {
    const { todo } = await saveNote.plan({ ...NOTE, map: "map-1" }, v.ctx());
    const before = v.nodes();
    v.breakAt(2);
    await expect(saveNote.run(kept(todo), v.ctx())).rejects.toThrow("Nothing was added.");
    expect(v.nodes()).toEqual(before);
    v.mutations.length = 0;
    v.breakAt(4);
    expect((await saveNote.run(kept(todo), v.ctx("change-2"))).text).toContain("could not be put into the map “Exports”");
  });

  it.each([
    [{ claim: "" }, "Give the note its claim"],
    [{ description: "" }, "Add a description"],
    // 101 signs, but 202 as JavaScript and the vault count.
    [{ description: "😀".repeat(101) }, "2 characters over the 200"],
    [{ content: " " }, "The note has no text"],
    [{ content: "see [[d3]]" }, "a mark like [[d1]]"],
    [{ content: "one\\ntwo" }, "written out"],
    [{ kind: "OPINION" }, "no notes of the kind"],
    [{ because: ["Three shops ask for it in this meeting."] }, "its own reason"],
    [{ because: ["because", "It says when the shops need it."] }, "Say in a whole sentence why the note rests on “The meeting”"],
    [{ because: ["Derived from this source here.", "It says when the shops need it."] }, "Say in a whole sentence"],
    [{ rests_on: ["source-1", "source-1"] }, "linked twice"],
    [{ rests_on: ["source-1", "elsewhere"] }, "isn't in this vault"],
    [{ rests_on: ["source-1", "map-1"] }, "“Exports” is neither"],
    [{ map: "note-1" }, "is not a map"],
    [{ confidence: ["grounded"] }, "whether the link is grounded or speculative"],
    [{ confidence: ["grounded", "sure"] }, "whether the link is grounded or speculative"],
  ])("refuses %j in a plain sentence", async (wrong, says) => {
    await expect(saveNote.plan({ ...NOTE, ...wrong }, v.ctx())).rejects.toThrow(says);
  });
});
