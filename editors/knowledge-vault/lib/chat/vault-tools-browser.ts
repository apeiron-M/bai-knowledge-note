/**
 * The vault's tools as the page runs them: every read is a request to the
 * Switchboard with the person's own bearer. The tools themselves are in
 * vault-tools.ts, which the Switchboard runs too.
 */
import { authHeaders } from "../../../shared/authed-fetch.js";
import { fetchDocumentState } from "../../../shared/document-state.js";
import { fetchKnowledgeGraph } from "../../../shared/knowledge-graph-route.js";
import {
  resolveKnowledgeGraphEndpoint,
  resolveReactorEndpoint,
} from "../../../shared/subgraph-endpoint.js";
import { resolveEnsNames } from "./ens.js";
import * as tools from "./vault-tools.js";
import type { GqlOutcome, ToolContext, VaultToolHost } from "./vault-tools.js";

export * from "./vault-tools.js";

async function post(
  endpoint: string,
  query: string,
  variables: Record<string, unknown>,
): Promise<GqlOutcome<unknown>> {
  let res: Response;
  try {
    res = await fetchKnowledgeGraph(endpoint, {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ query, variables }),
    });
  } catch (err) {
    return {
      error: `network: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  if (!res.ok) return { error: `Switchboard responded HTTP ${res.status}` };
  const json = (await res.json()) as {
    data?: unknown;
    errors?: { message?: string }[];
  };
  if (json.errors?.length) {
    return { error: json.errors.map((e) => e.message ?? "unknown").join("; ") };
  }
  if (json.data === undefined) return { error: "empty response" };
  return { data: json.data };
}

const host: VaultToolHost = {
  graph: (query, variables) => post(resolveKnowledgeGraphEndpoint(), query, variables),
  reactor: (query, variables) => post(resolveReactorEndpoint(), query, variables),
  document: fetchDocumentState,
  names: resolveEnsNames,
  memory: tools.newVaultToolMemory(),
};

export const executeTool = (name: string, args: Record<string, unknown>, ctx: Omit<ToolContext, "host">) =>
  tools.executeTool(name, args, { ...ctx, host });

type AfterHost<F> = F extends (host: VaultToolHost, ...rest: infer R) => infer A ? (...rest: R) => A : never;

export const noteTopics: AfterHost<typeof tools.noteTopics> = (...args) => tools.noteTopics(host, ...args);
export const checkWorkProposal: AfterHost<typeof tools.checkWorkProposal> = (...args) =>
  tools.checkWorkProposal(host, ...args);

/** Forget what earlier answers read: the document list, the sources, the note bodies already sent. */
export function resetVaultDocumentListing(): void {
  const { listing, members, library, bodiesSent } = host.memory;
  for (const kept of [listing, members, library, bodiesSent]) kept.clear();
}
