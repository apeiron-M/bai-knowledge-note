import { afterEach, describe, expect, it, vi } from "vitest";
import { knowledgeVault } from "../index.js";
import type { shapeSearch } from "../lib/actions/search.js";
import { searchAction } from "../lib/actions/search.js";
import { checkConnection, DEFAULT_RENOWN_URL, describeAuthFailure, knowledgeVaultAuth, loginExpiry, tokenExpiry } from "../lib/auth.js";
import { AUTH_PROP_ORDER, normalizeBaseUrl, readAuth, readLlm } from "../lib/common/auth-value.js";
import { KnowledgeVaultClient } from "../lib/common/client.js";
import { clientForContext } from "../lib/common/context.js";
import { classify, KnowledgeVaultApiError } from "../lib/common/errors.js";
import { ADDRESS, DRIVE, GOOD_TOKEN, LAPSED_TOKEN, startVaultServer, type VaultServer } from "./vault-server.js";

let server: VaultServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});
const clientOf = (baseUrl: string, token = GOOD_TOKEN) => new KnowledgeVaultClient({ baseUrl, token });

describe("the piece definition", () => {
  // Tests that call actions one by one never import index.ts; this one does,
  // so an action left out of the piece fails here.
  it("ships exactly these actions and triggers", () => {
    expect(Object.keys(knowledgeVault.actions()).sort()).toEqual(["check-health", "connect-notes", "extract-claims", "ingest-source", "place-in-mocs", "reweave-notes", "search", "verify-notes"]);
    expect(Object.keys(knowledgeVault.triggers())).toEqual(["new-pipeline-task", "unwoven-notes"]);
  });
});

describe("the base URL", () => {
  it.each([
    ["https://vault.example.com/", "https://vault.example.com"],
    ["  http://localhost:4001 ", "http://localhost:4001"],
  ])("accepts %j", (raw, want) => expect(normalizeBaseUrl(raw)).toBe(want));

  it.each(["https://vault.example.com/graphql", "https://vault.example.com/api", "https://vault.example.com/api/@powerhousedao/knowledge-note", "vault.example.com", "ftp://x.y"])(
    "refuses %j",
    (raw) => expect(() => normalizeBaseUrl(raw)).toThrow(KnowledgeVaultApiError),
  );

  it("reads both auth shapes: the action envelope and the flat validate value", () => {
    const flat = { base_url: "https://v.example", token: "t" };
    expect(readAuth(flat)).toEqual({ baseUrl: "https://v.example", token: "t" });
    expect(readAuth({ type: "CUSTOM_AUTH", props: flat })).toEqual({ baseUrl: "https://v.example", token: "t" });
  });

  describe("a connection without a Switchboard URL means the Switchboard the workflow runs on", () => {
    const own = { server: { publicUrl: "https://switchboard.renamed.example" } };

    it.each([undefined, null, "", "  "])("follows the server's own address for %j", (base_url) => {
      expect(readAuth({ base_url, token: "t" }, own).baseUrl).toBe("https://switchboard.renamed.example");
      expect(clientForContext({ auth: { props: { base_url, token: "t" } }, ...own }).credentials.baseUrl).toBe("https://switchboard.renamed.example");
    });

    it("keeps an address the connection names", () => {
      expect(readAuth({ base_url: "https://v.example", token: "t" }, own).baseUrl).toBe("https://v.example");
    });

    it("says what to do where the server's address isn't known", () => {
      const refusing = { get server(): never { throw new Error("not here"); } };
      for (const context of [undefined, {}, { server: { publicUrl: "http://reactor.invalid" } }, refusing]) {
        expect(() => readAuth({ token: "t" }, context)).toThrow(/Enter the URL on the connection, or set PUBLIC_URL/);
      }
    });

    it("needs no address for the model's key", () => {
      expect(readLlm({ token: "t", llm_api_key: "k" })?.apiKey).toBe("k");
      expect(readLlm({ token: "t" })).toBeUndefined();
    });

    it("passes the check on its token and is labelled as this Switchboard", async () => {
      expect(await knowledgeVaultAuth.validate!({ auth: { token: GOOD_TOKEN } } as never)).toEqual({ valid: true });
      expect(await knowledgeVaultAuth.validate!({ auth: { token: " " } } as never)).toMatchObject({ valid: false });
      expect(await knowledgeVaultAuth.getConnectionIdentifier!({ auth: { token: GOOD_TOKEN } } as never)).toMatch(/^this Switchboard/);
    });
  });
});

describe("error classification", () => {
  it("carries no own property for an absent field, so nothing crosses IPC as \"undefined\"", () => {
    const error = new KnowledgeVaultApiError("x", { category: "config" });
    expect(Object.keys(error).sort()).toEqual(["category", "name", "retryable"]);
    const full = new KnowledgeVaultApiError("x", { category: "validation", status: 400, code: "LINT_REACTOR", detail: [] });
    expect(full).toMatchObject({ status: 400, code: "LINT_REACTOR", detail: [] });
  });

  it("lets the vault's code decide over the status", () => {
    expect(classify(502, "CREATE_FAILED")).toEqual({ category: "server", retryable: true });
    expect(classify(502, "INGEST_REJECTED")).toEqual({ category: "server", retryable: false });
    expect(classify(400, "LINT_REACTOR")).toEqual({ category: "validation", retryable: false });
    expect(classify(503, "READ_BACK_INCOMPLETE")).toEqual({ category: "unconfirmed", retryable: false });
    expect(classify(503, undefined)).toEqual({ category: "server", retryable: true });
    expect(classify(413, undefined).category).toBe("validation");
  });
});

describe("the connection check, against the vault's real routes", () => {
  it("passes and names the identity and how many vaults it reads", async () => {
    server = await startVaultServer();
    await expect(checkConnection(clientOf(server.baseUrl))).resolves.toEqual({ address: ADDRESS, vaults: 1 });
    const label = await knowledgeVaultAuth.getConnectionIdentifier!({ auth: { base_url: server.baseUrl, token: GOOD_TOKEN } } as never);
    expect(label).toMatch(/^0xadba…bca4 @ 127\.0\.0\.1:\d+ · 1 vault$/);
  });

  it("says the token was rejected", async () => {
    server = await startVaultServer();
    const result = await knowledgeVaultAuth.validate!({ auth: { base_url: server.baseUrl, token: "stale" } } as never);
    expect(result.valid).toBe(false);
    expect((result as { error?: string }).error).toMatch(/rejected the token/);
  });

  it("says when the host resolves no caller identity", async () => {
    server = await startVaultServer({ identity: false });
    await expect(checkConnection(clientOf(server.baseUrl))).rejects.toThrow(/does not resolve caller identity/);
  });

  it("says when the identity can read no vault", async () => {
    server = await startVaultServer({ drives: [] });
    await expect(checkConnection(clientOf(server.baseUrl))).rejects.toThrow(/can read no vault/);
  });

  it("points a refused local address at the egress allow-list", async () => {
    // A port that was just free: nothing listens, so the connect is refused.
    const probe = await startVaultServer();
    const closedUrl = probe.baseUrl;
    await probe.close();
    const result = await knowledgeVaultAuth.validate!({ auth: { base_url: closedUrl, token: GOOD_TOKEN } } as never);
    expect(result.valid).toBe(false);
    expect((result as { error?: string }).error).toMatch(/PH_WORKFLOWS_EGRESS_ALLOW_ADDRESSES/);
  });

  it("maps every failure category to a sentence", () => {
    expect(describeAuthFailure(new KnowledgeVaultApiError("x", { category: "not_found" }))).toMatch(/not with a knowledge vault/);
    expect(describeAuthFailure(new Error("plain"))).toBe("plain");
    expect(describeAuthFailure("text")).toBe("text");
  });

  it("reads a JWT's expiry for the label, and ignores a token that is not one", () => {
    const payload = btoa(JSON.stringify({ exp: 1791203974 })).replace(/=+$/, "");
    expect(tokenExpiry(`h.${payload}.s`)).toBe("2026-10-05");
    expect(tokenExpiry("not-a-jwt")).toBeUndefined();
  });
});

describe("search", () => {
  const run = (propsValue: Record<string, unknown>, baseUrl: string) =>
    searchAction.run({ auth: { type: "CUSTOM_AUTH", props: { base_url: baseUrl, token: GOOD_TOKEN } }, propsValue } as never);

  it("calls the real search route and flattens the hits for later steps", async () => {
    server = await startVaultServer();
    const out = (await run({ drive: DRIVE.id, query: "how does sync work", limit: 99, include_content: true }, server.baseUrl)) as ReturnType<typeof shapeSearch>;
    expect(server.requests.at(-1)).toMatchObject({ path: "search", query: { drive: DRIVE.id, q: "how does sync work", mode: "semantic", limit: "25", related: "10", content: "1" } });
    expect(out.count).toBe(3);
    expect(out.first_id).toBe("n1");
    expect(out.first_title).toBe("Sync works by channels");
    expect(out.hits[0]).toMatchObject({ id: "n1", similarity: 0.91, document_type: null, note_type: "concept", status: "CANONICAL", content: "body" });
  });

  it("filters weak matches and MoCs on request", async () => {
    server = await startVaultServer();
    const out = (await run({ drive: DRIVE.id, query: "sync", min_similarity: 0.5, exclude_mocs: true }, server.baseUrl)) as ReturnType<typeof shapeSearch>;
    expect(out.hits.map((h) => h.id)).toEqual(["n1"]);
    expect(server.requests.at(-1)?.query.content).toBeUndefined();
  });

  it("adds the route's own markdown digest when asked", async () => {
    server = await startVaultServer();
    const out = (await run({ drive: DRIVE.id, query: "sync", as_markdown: true }, server.baseUrl)) as { markdown: string };
    expect(server.requests.at(-1)?.accept).toBe("text/markdown");
    expect(out.markdown).toContain("Sync works by channels");
  });

  it("surfaces the route's 400 as a validation error, not a crash", async () => {
    server = await startVaultServer();
    await expect(run({ drive: "", query: "x" }, server.baseUrl)).rejects.toMatchObject({ status: 400, category: "validation", code: "BAD_REQUEST" });
  });
});

describe("a pasted token", () => {
  it.each([
    ["eyJa.b.c", "eyJa.b.c"],
    ["  eyJa.b.c\n", "eyJa.b.c"],
    ["Bearer eyJa.b.c", "eyJa.b.c"],
    ['"bearer  eyJa.b.c"\n', "eyJa.b.c"],
  ])("%j is sent as the bare token", (pasted, sent) => {
    expect(readAuth({ base_url: "https://v.test", token: pasted }).token).toBe(sent);
  });
  it("that is only whitespace or quotes counts as missing", () => {
    expect(() => readAuth({ base_url: "https://v.test", token: " '' \n" })).toThrow(/no API token/);
  });
  it("gets a failure message that names what was actually wrong", () => {
    expect(describeAuthFailure(new KnowledgeVaultApiError("x", { category: "credential", status: 401 }))).toMatch(/Paste only the token/);
    expect(describeAuthFailure(new KnowledgeVaultApiError("The LLM provider rejected the API key.", { category: "credential" }))).toBe("The LLM provider rejected the API key.");
  });
});

describe("where the model runs, from the connection", () => {
  it("reads where the model runs from the connection", () => {
    const base = { base_url: "http://127.0.0.1:4201", token: "t", llm_api_key: "k", llm_base_url: "http://127.0.0.1:4202/llm/v1" };
    expect(readAuth({ ...base, llm_locality: "hosted" }).llm?.locality).toBe("hosted");
    expect(readAuth({ ...base, llm_locality: "local" }).llm?.locality).toBe("local");
    expect(readAuth({ ...base, llm_locality: "elsewhere" }).llm?.locality).toBeUndefined();
    // Studio's positional form: the sixth prop
    expect(readAuth({ "0": "http://127.0.0.1:4201", "1": "t", "2": "k", "3": "http://127.0.0.1:4202/llm/v1", "4": "m", "5": "hosted" }).llm?.locality).toBe("hosted");
  });
});

describe("a connection made in Studio on dev.28", () => {
  it("stores fields by position; they are read back by name", () => {
    const credentials = readAuth({ props: { "0": "https://v.test", "1": "Bearer eyJa.b.c", "2": "sk-or-1", "4": "m/x" } });
    expect(credentials).toMatchObject({ baseUrl: "https://v.test", token: "eyJa.b.c", llm: { apiKey: "sk-or-1", defaultModel: "m/x" } });
  });
  it("declares its props in the order the position mapping assumes", () => {
    expect(Object.keys((knowledgeVaultAuth as unknown as { props: Record<string, unknown> }).props)).toEqual([...AUTH_PROP_ORDER]);
  });
  it("leaves named props alone", () => {
    expect(readAuth({ base_url: "https://v.test", token: "t", "0": "https://other.test" }).baseUrl).toBe("https://v.test");
  });
});

describe("a lapsed Renown login", () => {
  const DID = "did:key:zDnaeTest";
  // exp 2027-01-12: the token itself is good for months.
  const JWT = `h.${btoa(JSON.stringify({ exp: 1799769600, iss: DID, vc: { credentialSubject: { address: ADDRESS, chainId: 1 } } })).replace(/=+$/, "")}.s`;
  const credential = (over: Record<string, unknown> = {}) => ({
    credential: { credentialSubject: { id: DID }, expirationDate: "2026-10-28T16:28:30.964Z", ...over },
  });
  const href = (input: string | URL | Request | undefined) => (input === undefined ? "" : typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  const renown = (answer: Response | Error) => vi.fn<typeof fetch>(() => (answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer)));

  it("fails a step with what to do, not just the Switchboard's words", async () => {
    server = await startVaultServer();
    const error: unknown = await clientOf(server.baseUrl, LAPSED_TOKEN).ping().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(KnowledgeVaultApiError);
    expect(error).toMatchObject({ status: 401, category: "credential" });
    expect((error as Error).message).toMatch(/^Credentials no longer valid: the Renown login that signed this token has lapsed\. A `ph login` lasts 7 days/);
    expect((error as Error).message).toContain("Run `ph login` again in the directory that minted the token");
  });

  it("tells the connection form to renew the login, and a bad token to be re-pasted", async () => {
    server = await startVaultServer();
    const lapsed = await knowledgeVaultAuth.validate!({ auth: { base_url: server.baseUrl, token: LAPSED_TOKEN } } as never);
    expect((lapsed as { error?: string }).error).toMatch(/^The Switchboard rejected the token because the Renown login that signed it has lapsed\. A `ph login` lasts 7 days/);
    const bad = await knowledgeVaultAuth.validate!({ auth: { base_url: server.baseUrl, token: "stale" } } as never);
    expect((bad as { error?: string }).error).toMatch(/Paste only the token/);
    expect((bad as { error?: string }).error).not.toMatch(/lapsed/);
  });

  it("asks Renown when the token's login expires", async () => {
    const fetchImpl = renown(Response.json(credential()));
    await expect(loginExpiry(JWT, fetchImpl)).resolves.toBe("2026-10-28");
    const url = new URL(href(fetchImpl.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe(`${DEFAULT_RENOWN_URL}/api/auth/credential`);
    expect(Object.fromEntries(url.searchParams)).toEqual({ address: ADDRESS, chainId: "1", connectId: DID, appId: DID });
  });

  it.each([
    ["a credential for another key", Response.json(credential({ credentialSubject: { id: "did:key:other" } }))],
    ["no credential (lapsed or revoked)", Response.json({})],
    ["a credential without an expiry", Response.json(credential({ expirationDate: undefined }))],
    ["an unreadable expiry", Response.json(credential({ expirationDate: "soon" }))],
    ["an error answer", new Response("down", { status: 503 })],
    ["an unreachable Renown", new Error("ENOTFOUND")],
  ])("leaves the login out on %s", async (_, answer) => {
    await expect(loginExpiry(JWT, renown(answer))).resolves.toBeUndefined();
  });

  it("asks nothing for a token that is not a Renown JWT", async () => {
    const fetchImpl = renown(Response.json(credential()));
    await expect(loginExpiry(GOOD_TOKEN, fetchImpl)).resolves.toBeUndefined();
    await expect(loginExpiry(`h.${btoa(JSON.stringify({ iss: DID }))}.s`, fetchImpl)).resolves.toBeUndefined();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("puts the login's expiry beside the token's in the connection label", async () => {
    server = await startVaultServer({ token: JWT });
    const realFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (input: string | URL | Request, init?: RequestInit) =>
      href(input).startsWith(DEFAULT_RENOWN_URL) ? Promise.resolve(Response.json(credential())) : realFetch(input, init),
    );
    try {
      const label = await knowledgeVaultAuth.getConnectionIdentifier!({ auth: { base_url: server.baseUrl, token: JWT } } as never);
      expect(label).toMatch(/ · 1 vault · token expires 2027-01-12 · login expires 2026-10-28$/);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
