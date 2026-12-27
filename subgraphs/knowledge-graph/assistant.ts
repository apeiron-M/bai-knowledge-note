/**
 * What the vault brings along for an AI of another app on this Switchboard,
 * such as a bot in Power Chat: the read tools of its own chat, and how to use
 * them.
 *
 * It is left in a registry that all packages share (`powerhouse.assistants` on
 * globalThis, a Map by package name), so neither side imports the other. Who
 * uses it checks who may read the vault, and passes `ask`: queries to this
 * Switchboard, in process, with the access of the person it answers for. No
 * tool here fetches anything itself, and none of them writes: what a bot may
 * change stands apart, in `changes` (changes-write.ts).
 */
import {
  driveMembers,
  executeTool,
  newVaultToolMemory,
  noteTitles,
  VAULT_TOOLS,
  type GqlSend,
  type VaultToolHost,
  type VaultToolMemory,
} from "../../editors/knowledge-vault/lib/chat/vault-tools.js";
import { DOC_QUERY, documentFrom, type DocumentPayload } from "../../editors/shared/document-query.js";
import { ASSISTANT_INSTRUCTIONS } from "./assistant-instructions.js";
import { saveNote } from "./changes-notes.js";
import { queueSource } from "./changes-queue.js";
import { addSource } from "./changes-sources.js";
import { workChanges } from "./changes-work.js";
import { QUEUE_TYPE, queueStanding, tasksIn } from "./queue.js";

export interface AssistantContext {
  driveId: string;
  signal: AbortSignal;
  /** A query to a subgraph by name, or to the Switchboard's own documents (null). Rejects on any error. */
  ask(subgraph: string | null, query: string, variables?: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** What the asking app calls these people, by lowercase address. */
  names(addresses: readonly string[]): Promise<ReadonlyMap<string, string>>;
  /** Kept for one question, so its tools read the vault's lists once. */
  memory: Map<string, unknown>;
}

export interface AssistantAnswer {
  text: string;
  /** Every document the text names. */
  documents: { id: string; title: string }[];
}

const REGISTRY = Symbol.for("powerhouse.assistants");
const PACKAGE = "@powerhousedao/knowledge-note";
/** Titles looked up for documents a result names only by id. */
const MAX_TITLES = 100;

/** The tools' host: this Switchboard, and only documents of this vault. */
function hostOn(ctx: AssistantContext, onError: () => unknown): VaultToolHost {
  const send =
    (subgraph: string | null): GqlSend =>
    async (query, variables) => {
      try {
        return { data: await ctx.ask(subgraph, query, variables) };
      } catch {
        onError();
        return { error: "the vault could not be read" };
      }
    };
  let memory = ctx.memory.get("vault-tools") as VaultToolMemory | undefined;
  if (!memory) ctx.memory.set("vault-tools", (memory = newVaultToolMemory()));
  const reactor = send(null);
  const host: VaultToolHost = {
    graph: send("knowledge-graph"),
    reactor,
    document: async (id) => {
      // A project can name a breakdown of another drive, which the caller answers nobody for.
      if (!(await driveMembers(host, ctx.driveId))?.has(id)) return null;
      const read = await reactor(DOC_QUERY, { id });
      if ("error" in read) throw new Error(read.error);
      return documentFrom(id, { data: read.data as DocumentPayload["data"] });
    },
    names: async (addresses) => {
      const known = await ctx.names(addresses);
      return new Map(
        addresses.flatMap((address) => {
          const name = known.get(address.toLowerCase());
          return name ? [[address, name] as const] : [];
        }),
      );
    },
    memory,
    strictMembership: true,
  };
  return host;
}

/** Titles a result gives beside a document's id, under whichever of the two keys it uses. */
function titlesIn(data: unknown): Map<string, string> {
  const titles = new Map<string, string>();
  const visit = (value: unknown) => {
    if (value === null || typeof value !== "object") return;
    if (Array.isArray(value)) return value.forEach(visit);
    const { documentId, id, title } = value as Record<string, unknown>;
    const of = typeof documentId === "string" ? documentId : id;
    if (typeof of === "string" && typeof title === "string" && title.trim()) titles.set(of, title.trim());
    Object.values(value).forEach(visit);
  };
  visit(data);
  return titles;
}

/** A source doesn't say whether it waits to be turned into notes, or that this failed: only the queue does. */
async function withQueue(data: unknown, host: VaultToolHost, driveId: string): Promise<unknown> {
  const { documentId, documentType, offset } = data as Record<string, unknown>;
  if (documentType !== "bai/source" || typeof documentId !== "string" || offset) return data;
  const queueId = [...((await driveMembers(host, driveId)) ?? [])].find(([, member]) => member.documentType === QUEUE_TYPE)?.[0];
  if (!queueId) return data;
  const state = await host.document(queueId).then((queue) => queue?.state, () => undefined);
  return state ? { ...(data as object), queue: queueStanding(tasksIn(state), documentId, Date.now()) } : data;
}

async function run(name: string, args: Record<string, unknown>, ctx: AssistantContext): Promise<AssistantAnswer> {
  const failed: true[] = [];
  const host = hostOn(ctx, () => failed.push(true));
  const { driveId } = ctx;
  const result = await executeTool(name, args, { driveId, host });
  if (!result.ok) {
    // An answer such as "no note with this id" is one; an unreachable vault is none.
    if (failed.length) throw new Error(result.error);
    return { text: result.error, documents: [] };
  }
  const data = name === "read_document" ? await withQueue(result.data, host, driveId) : result.data;
  // A null says "not recorded" and costs as much as a value.
  const json = JSON.stringify(data, (_, value: unknown) => (value === null ? undefined : value));
  const text = `${result.summary}\n${json}`;
  // The vault's own list says what is a document: a result names some by id alone, or inside a text.
  const members = await driveMembers(host, driveId);
  const named = [...(members ?? [])].filter(([id]) => text.includes(id));
  const titles = titlesIn(result.data);
  const untitled = named.flatMap(([id]) => (titles.has(id) ? [] : [id]));
  const looked = await noteTitles(host, driveId, untitled, MAX_TITLES);
  return {
    text,
    documents: named.map(([id, { name: treeName }]) => ({
      id,
      title: titles.get(id) ?? looked.get(id) ?? treeName ?? "Untitled",
    })),
  };
}

export const assistant = {
  version: 1,
  editors: ["knowledge-vault"],
  types: ["bai/vault-config"],
  name: "Knowledge vault",
  about:
    "Projects, deliverables, budgets and goals; what changed in a subject over weeks or months, and what the vault held before; contradictions; maps and topics; notes that wait for review; who edits the vault; its sources by folder, kind and status.",
  instructions: ASSISTANT_INSTRUCTIONS,
  tools: VAULT_TOOLS.map(({ function: { name, description, parameters } }) => ({
    name,
    description,
    parameters,
    reads: true,
    run: (args: Record<string, unknown>, ctx: AssistantContext) => run(name, args, ctx),
  })),
  changes: [addSource, queueSource, saveNote, ...workChanges],
} as const;

/** Called when the Switchboard sets the subgraph up; again after a reload, which replaces the offer. */
export function offerAssistant(): void {
  const shared = globalThis as { [REGISTRY]?: Map<string, unknown> };
  (shared[REGISTRY] ??= new Map()).set(PACKAGE, assistant);
}
