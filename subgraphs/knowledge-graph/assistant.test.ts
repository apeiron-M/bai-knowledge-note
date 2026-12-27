/** What the vault offers an AI of another app: its read tools, through the caller's own `ask`. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VAULT_TOOLS } from "../../editors/knowledge-vault/lib/chat/vault-tools.js";
import { assistant, offerAssistant, type AssistantContext } from "./assistant.js";

const ALICE = "0xAbCd000000000000000000000000000000001234";
const NODES = [
  { id: "note-a", kind: "file", name: "a-slug", documentType: "bai/knowledge-note" },
  { id: "source-b", kind: "file", name: "The meeting", documentType: "bai/source" },
  { id: "scope-c", kind: "file", name: "Platform", documentType: "powerhouse/scopeofwork" },
];

type Asked = { subgraph: string | null; query: string; variables: Record<string, unknown> };

/** A question against a Switchboard that answers with `answers`, by a word of the query. */
function question(answers: Record<string, unknown>) {
  const asked: Asked[] = [];
  const ctx: AssistantContext = {
    driveId: "drive-1",
    signal: new AbortController().signal,
    memory: new Map(),
    names: (addresses) =>
      Promise.resolve(new Map(addresses.map((a) => [a.toLowerCase(), a === ALICE ? "Alice" : ""] as const))),
    ask: (subgraph, query, variables = {}) => {
      asked.push({ subgraph, query, variables });
      const all: Record<string, unknown> = {
        "query DriveTree": { document: { document: { state: { global: { nodes: NODES } } } } },
        "query NT(": {},
        ...answers,
      };
      const key = Object.keys(all).find((word) => query.includes(word));
      const found = key === undefined ? undefined : all[key];
      const answer = typeof found === "function" ? (found as (given: Record<string, unknown>) => unknown)(variables) : found;
      return answer === undefined || answer instanceof Error
        ? Promise.reject(answer ?? new Error(`not expected: ${query.slice(0, 60)}`))
        : Promise.resolve(answer as Record<string, unknown>);
    },
  };
  const run = (name: string, args: Record<string, unknown> = {}) => {
    const tool = assistant.tools.find((t) => t.name === name);
    if (!tool) throw new Error(`no tool ${name}`);
    return tool.run(args, ctx);
  };
  return { asked, run };
}

const fetched = vi.fn();
beforeEach(() => vi.stubGlobal("fetch", fetched));
afterEach(() => {
  // Everything goes through the caller's `ask`: names, documents, the graph.
  expect(fetched).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe("the offer", () => {
  it("holds the chat's read tools, and nothing that writes or leaves the vault", () => {
    expect(assistant.tools.map((t) => t.name)).toEqual(VAULT_TOOLS.map((t) => t.function.name));
    expect(assistant.tools.every((t) => t.reads)).toBe(true);
    expect(assistant.instructions).not.toMatch(/propose_|search_web|ens_lookup|card/);
  });

  it("names in its instructions only tools that it has", () => {
    const names = new Set<string>(assistant.tools.map((t) => t.name));
    for (const word of assistant.instructions.match(/\b[a-z]+_[a-z_]+\b/g) ?? []) {
      expect(names, word).toContain(word);
    }
  });

  it("is left in the shared registry, once, whoever made it", () => {
    const key = Symbol.for("powerhouse.assistants");
    const shared = globalThis as { [key]?: Map<string, unknown> };
    shared[key] = new Map([["other", 1]]);
    offerAssistant();
    offerAssistant();
    expect([...shared[key].keys()]).toEqual(["other", "@powerhousedao/knowledge-note"]);
    delete shared[key];
    offerAssistant();
    expect((shared[key] as Map<string, unknown> | undefined)?.size).toBe(1);
    delete shared[key];
  });
});

describe("a tool", () => {
  it("asks the vault's graph and names the documents it found, by title", async () => {
    const { asked, run } = question({
      knowledgeGraphByTopic: {
        knowledgeGraphByTopic: [{ documentId: "note-a", title: "A claim", description: null, status: "CANONICAL" }],
      },
    });
    const { text, documents } = await run("notes_by_topic", { topic: "work" });
    expect(text).toContain("topic #work → 1 note");
    expect(text).not.toContain("null");
    expect(documents).toEqual([{ id: "note-a", title: "A claim" }]);
    expect(asked[0]).toMatchObject({ subgraph: "knowledge-graph", variables: { driveId: "drive-1", topic: "work" } });
  });

  it("gives the documents it names only by id their titles", async () => {
    const { run } = question({
      knowledgeGraphForwardLinks: { out: [], inc: [] },
      "query NT(": { n0: { title: "Looked up" } },
      "query N(": { knowledgeGraphNodeByDocumentId: { title: "A", content: "See [[note-a]] and [[source-b]]." } },
    });
    const { documents } = await run("read_note", { documentId: "elsewhere" });
    expect(documents).toEqual([
      { id: "note-a", title: "Looked up" },
      { id: "source-b", title: "The meeting" },
    ]);
  });

  it("calls people what the asking app calls them", async () => {
    const { run } = question({
      knowledgeGraphActivity: {
        knowledgeGraphActivity: [
          { documentId: "note-a", timestamp: "2026-12-01T00:00:00Z", signerAddress: ALICE, signerApp: "Connect" },
        ],
      },
    });
    expect((await run("vault_editors")).text).toContain("most active: Alice with 1");
  });

  it("says what is wrong with a question, and fails when the vault does not answer", async () => {
    const { run } = question({ knowledgeGraphTopics: new Error("down: a secret") });
    await expect(run("read_note")).resolves.toEqual({ text: "read_note needs a documentId", documents: [] });
    await expect(run("list_topics")).rejects.toThrow("the vault could not be read");
  });

  it("reads nothing outside the vault, not even when the vault's list cannot be read", async () => {
    const other = { id: "other-drive", name: "Other", documentType: "bai/source" };
    const found = { findDocuments: { hasNextPage: false, items: [other, { id: "source-b", name: "The meeting" }] } };
    const inside = question({ findDocuments: found });
    const { text } = await inside.run("list_documents", { documentType: "bai/source" });
    expect(text).toContain("The meeting");
    expect(text).not.toContain("Other");
    expect((await inside.run("read_document", { documentId: "other-drive" })).text).toContain("not in this vault");
    expect(inside.asked.some(({ variables }) => variables.id === "other-drive")).toBe(false);

    const blind = question({ findDocuments: found, "query DriveTree": new Error("no") });
    await expect(blind.run("list_documents", { documentType: "bai/source" })).rejects.toThrow();
    await expect(blind.run("read_document", { documentId: "other-drive" })).rejects.toThrow();
  });

  it("does not follow a project to a breakdown in another drive", async () => {
    const scope = {
      title: "Platform",
      status: "IN_PROGRESS",
      projects: [{ id: "p1", title: "Tills", code: "T", wbsRef: "other-wbs", scope: { deliverables: [] } }],
    };
    const { asked, run } = question({
      "query DocState": { document: { document: { id: "scope-c", documentType: "powerhouse/scopeofwork", state: { global: scope } } } },
    });
    const { text } = await run("read_document", { documentId: "scope-c" });
    expect(text).toContain("Tills");
    expect(asked.some(({ variables }) => variables.id === "other-wbs")).toBe(false);
  });

  it("says of a source that turning it into notes failed, which the source itself doesn't", async () => {
    const document = (id: string, documentType: string, global: object) => ({ document: { document: { id, name: "The meeting", documentType, state: { global } } } });
    const nodes = [...NODES, { id: "queue-q", kind: "file", name: "PipelineQueue", documentType: "bai/pipeline-queue" }];
    const { run } = question({
      "query DriveTree": { document: { document: { state: { global: { nodes } } } } },
      "document(": (variables: Record<string, unknown>) =>
        variables.id === "queue-q"
          ? document("queue-q", "bai/pipeline-queue", { tasks: [{ taskType: "claim", documentRef: "source-b", status: "FAILED", currentPhase: "create", createdAt: "2026-12-20T00:00:00.000Z", updatedAt: "2026-12-21T00:00:00.000Z", handoffs: [] }] })
          : document("source-b", "bai/source", { title: "The meeting", content: "Words.", status: "EXTRACTING" }),
    });
    expect((await run("read_document", { documentId: "source-b" })).text).toContain('"queue":{"status":"FAILED"');
  });

  it("reads the vault's list once for a question, and sends a note's text once", async () => {
    const node = { documentId: "note-a", title: "A claim", content: "The whole text." };
    const { asked, run } = question({
      knowledgeGraphSemanticSearch: {
        knowledgeGraphSemanticSearch: [{ similarity: 0.9, matchedBy: ["semantic"], node }],
      },
      "query FL(": { l0: [] },
    });
    expect((await run("search_vault", { query: "claim" })).text).toContain("The whole text.");
    expect((await run("search_vault", { query: "claim" })).text).not.toContain("The whole text.");
    expect(asked.filter(({ query }) => query.includes("DriveTree"))).toHaveLength(1);
  });
});
