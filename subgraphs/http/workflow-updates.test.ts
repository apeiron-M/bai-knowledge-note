import {
  createPublicKey,
  generateKeyPairSync,
  verify,
  type JsonWebKeyInput,
} from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  KEY_NAME,
  VAULT_PIECE,
  isVaultWorkflow,
  ownGraphqlUrls,
  publisherFrom,
  startWorkflowUpdates,
  updateOps,
  updateVaultWorkflows,
  type Gql,
  type WorkflowState,
} from "./workflow-updates.js";

const CORE = "@powerhousedao/piece-core";
const ADDRESS = "0x00000000000000000000000000000000000000Aa";
const PERSON = "0x00000000000000000000000000000000000000bb";
const VERSIONS = new Map([
  [VAULT_PIECE, "2.0.0"],
  [CORE, "7.0.0"],
  ["@powerhousedao/piece-reactor", "7.0.0"],
]);

function keyText(user: Record<string, unknown> = {}, curve = "P-256") {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: curve,
  });
  return JSON.stringify({
    keyPair: {
      privateKey: privateKey.export({ format: "jwk" }),
      publicKey: publicKey.export({ format: "jwk" }),
    },
    user: {
      address: ADDRESS,
      networkId: "eip155",
      chainId: 1,
      credential: { expirationDate: "2999-01-01T00:00:00.000Z" },
      ...user,
    },
  });
}

/** A published workflow: a core trigger and one vault step, both on old versions unless told otherwise. */
function workflow(
  { vault = "1.0.0", core = "6.0.0" } = {},
  extra: Partial<WorkflowState> = {},
): WorkflowState {
  const definition = () => ({
    version: 3,
    trigger: {
      id: "t",
      pieceName: CORE,
      pieceVersion: core,
      triggerName: "webhook",
      config: { pieceVersion: "mine" },
    },
    steps: [
      {
        id: "s",
        pieceName: VAULT_PIECE,
        pieceVersion: vault,
        actionName: "ingest-source",
        config: { a: 1 },
      },
    ],
    edges: [],
    variables: [],
    policy: { onFailure: "PARK" },
  });
  return {
    ...definition(),
    name: "Notes",
    status: "ENABLED",
    published: definition(),
    ...extra,
  };
}

type Saved = {
  keyPair: { publicKey: JsonWebKeyInput["key"]; privateKey: { d: string } };
};
type Claims = { vc: { credentialSubject: unknown } };
type Signed = {
  signer: {
    user: { address: string };
    app: { key: string };
    signatures: unknown[];
  };
};
type Job = {
  documentIdOrSlug: string;
  actions: { type: string; input: unknown; context: Signed }[];
};

/** A Switchboard holding these workflows; `signedBy` is who published each last. */
function switchboard(
  workflows: Record<string, WorkflowState>,
  {
    signedBy = {},
    identity = { address: null, key: "did:key:server" },
    refuse = [],
  }: {
    signedBy?: Record<string, string | null>;
    identity?: { address: string | null; key: string | null } | null;
    refuse?: string[];
  } = {},
) {
  const jobs: Job[] = [];
  const gql: Gql = <T>(
    query: string,
    variables: Record<string, unknown> = {},
  ) => {
    const answer = () => {
      if (query.includes("reactorIdentity"))
        return { workflowRuntime: { reactorIdentity: identity } };
      if (query.includes("pieceActions"))
        return {
          workflowRuntime: {
            pieceActions: { version: VERSIONS.get(variables.name as string) },
          },
        };
      if (query.includes("findDocuments"))
        return variables.cursor
          ? {
              findDocuments: {
                items: [{ id: "studio", preferredEditor: "workflow-studio" }],
                hasNextPage: false,
              },
            }
          : {
              findDocuments: {
                items: [{ id: "vault", preferredEditor: "knowledge-vault" }],
                hasNextPage: true,
                cursor: "2",
              },
            };
      if (query.includes("PUBLISH_WORKFLOW")) {
        const last = signedBy[variables.id as string];
        const by = (address: string | null | undefined) => ({
          action: {
            context: address ? { signer: { user: { address } } } : null,
          },
        });
        return variables.cursor
          ? {
              document: {
                document: {
                  operations: { items: [by(last)], hasNextPage: false },
                },
              },
            }
          : {
              document: {
                document: {
                  operations: {
                    items: [by(PERSON)],
                    hasNextPage: true,
                    cursor: "2",
                  },
                },
              },
            };
      }
      if (query.includes("executeBatch")) {
        const job = (variables.jobs as Job[])[0];
        jobs.push(job);
        const result = refuse.includes(job.documentIdOrSlug)
          ? {
              allApplied: false,
              actions: [{ kind: "denied", message: "no access" }],
            }
          : { allApplied: true };
        return {
          executeBatch: {
            jobs: [{ job: { status: "READ_READY", result, error: null } }],
          },
        };
      }
      if (variables.id === "vault")
        throw new Error("the vault drive must not be read");
      const global =
        variables.id === "studio"
          ? {
              nodes: [
                { id: "c", documentType: "powerhouse/connection" },
                ...Object.keys(workflows).map((id) => ({
                  id,
                  documentType: "powerhouse/workflow",
                })),
              ],
            }
          : workflows[variables.id as string];
      return { document: { document: { state: { global } } } };
    };
    return Promise.resolve().then(answer) as Promise<T>;
  };
  return { gql, jobs };
}

const run = (gql: Gql, text = keyText(), more = {}) => {
  const log = vi.fn<(line: string) => void>();
  return {
    log,
    done: updateVaultWorkflows({
      gql,
      publisher: publisherFrom(text),
      log,
      waitMs: 0,
      ...more,
    }),
  };
};

describe("publisherFrom", () => {
  it("makes a bearer token the key itself signed, naming the publisher", () => {
    const text = keyText();
    const publisher = publisherFrom(text, 1_000_000);
    const [head, body, signature] = publisher.token.split(".");
    const key = createPublicKey({
      key: (JSON.parse(text) as Saved).keyPair.publicKey,
      format: "jwk",
    });
    expect(
      verify(
        "sha256",
        Buffer.from(`${head}.${body}`),
        { key, dsaEncoding: "ieee-p1363" },
        Buffer.from(signature, "base64url"),
      ),
    ).toBe(true);
    const claims = JSON.parse(
      Buffer.from(body, "base64url").toString(),
    ) as Claims;
    expect(claims).toMatchObject({
      iss: publisher.key,
      sub: publisher.key,
      exp: 1000 + 3600,
    });
    expect(claims.vc.credentialSubject).toEqual({
      address: ADDRESS,
      networkId: "eip155",
      chainId: 1,
    });
    expect(publisher.key).toMatch(/^did:key:zDn/);
    expect(publisher.address).toBe(ADDRESS.toLowerCase());
  });

  it("refuses what it cannot use, without repeating the text", () => {
    const refusal = (text: string) => {
      try {
        publisherFrom(text);
      } catch (error) {
        return String(error);
      }
      throw new Error("accepted");
    };
    expect(refusal("secret-text")).toMatch(/not valid JSON/);
    expect(refusal("secret-text")).not.toContain("secret-text");
    // A wallet's own private key, which is a different thing.
    expect(
      refusal(JSON.stringify({ address: ADDRESS, privateKey: "0xsecret" })),
    ).toMatch(/no P-256 private key/);
    expect(refusal(keyText({}, "secp256k1"))).toMatch(/no P-256 private key/);
    expect(refusal(keyText({ address: undefined }))).toMatch(/no Renown login/);
    expect(
      refusal(
        keyText({ credential: { expirationDate: "2020-01-02T00:00:00.000Z" } }),
      ),
    ).toMatch(/expired on 2020-01-02/);
  });
});

describe("updateOps", () => {
  const options = {
    publishAgain: false,
    publishedAt: "2026-12-24T00:00:00.000Z",
  };

  it("moves the trigger and every step, then publishes once", () => {
    expect(updateOps(workflow(), VERSIONS, options)).toEqual([
      { type: "SET_TRIGGER_PIECE_VERSION", input: { pieceVersion: "7.0.0" } },
      { type: "UPDATE_STEP", input: { id: "s", pieceVersion: "2.0.0" } },
      { type: "PUBLISH_WORKFLOW", input: { publishedAt: options.publishedAt } },
    ]);
  });

  it("does nothing to a workflow that is up to date, unless someone else published it", () => {
    const current = workflow({ vault: "2.0.0", core: "7.0.0" });
    expect(updateOps(current, VERSIONS, options)).toEqual([]);
    expect(
      updateOps(current, VERSIONS, { ...options, publishAgain: true }),
    ).toEqual([
      { type: "PUBLISH_WORKFLOW", input: { publishedAt: options.publishedAt } },
    ]);
  });

  it("publishes a draft whose versions were already moved", () => {
    const state = workflow(
      { vault: "2.0.0", core: "7.0.0" },
      { published: workflow().published },
    );
    expect(updateOps(state, VERSIONS, options)).toEqual([
      { type: "PUBLISH_WORKFLOW", input: { publishedAt: options.publishedAt } },
    ]);
  });

  it("never publishes someone's unfinished edits, a config key named like a version included", () => {
    const edited = workflow();
    (edited.steps![0] as { config?: unknown }).config = { a: 2 };
    expect(updateOps(edited, VERSIONS, options)).toBe("edited");
    const configEdited = workflow();
    (configEdited.trigger as { config?: unknown }).config = {
      pieceVersion: "other",
    };
    expect(updateOps(configEdited, VERSIONS, options)).toBe("edited");
  });

  it("does not take a test result, a moved box or an empty field for an edit", () => {
    const state = workflow();
    Object.assign(state.steps![0], {
      lastTest: { ok: true },
      updatedAt: "x",
      position: { x: 1 },
      skip: null,
    });
    expect(updateOps(state, VERSIONS, options)).toHaveLength(3);
  });

  it("leaves a workflow that was never published", () => {
    expect(
      updateOps(workflow({}, { published: null }), VERSIONS, options),
    ).toEqual([]);
  });

  it("leaves pieces it has no version for", () => {
    const state = workflow({ vault: "2.0.0", core: "7.0.0" });
    for (const d of [state, state.published!])
      d.steps!.push({
        id: "x",
        pieceName: "@activepieces/piece-http",
        pieceVersion: "0.1.0",
      });
    expect(updateOps(state, VERSIONS, options)).toEqual([]);
  });
});

describe("isVaultWorkflow", () => {
  it("takes a workflow with the vault's piece, not another app's", () => {
    expect(isVaultWorkflow(workflow())).toBe(true);
    expect(
      isVaultWorkflow(workflow({}, { managedBy: { label: "Grants" } })),
    ).toBe(false);
    expect(
      isVaultWorkflow({ steps: [{ pieceName: CORE }], published: null }),
    ).toBe(false);
  });
});

describe("updateVaultWorkflows", () => {
  it("updates old workflows and ones a person published, signs every action as the publisher, and is then done", async () => {
    const current = workflow({ vault: "2.0.0", core: "7.0.0" });
    const { gql, jobs } = switchboard(
      {
        old: workflow(),
        byPerson: current,
        fine: current,
        other: { steps: [{ pieceName: CORE }] },
      },
      { signedBy: { old: ADDRESS, byPerson: PERSON, fine: ADDRESS } },
    );
    const text = keyText();
    const { done, log } = run(gql, text);
    await expect(done).resolves.toEqual({
      updated: ["Notes", "Notes"],
      current: ["Notes"],
      held: [],
      failed: [],
    });
    expect(jobs.map((job) => job.documentIdOrSlug)).toEqual([
      "old",
      "byPerson",
    ]);
    expect(jobs[1].actions.map((a) => a.type)).toEqual(["PUBLISH_WORKFLOW"]);
    for (const { context } of jobs.flatMap((job) => job.actions)) {
      expect(context.signer.user.address).toBe(ADDRESS);
      expect(context.signer.app.key).toBe(publisherFrom(text).key);
      expect(context.signer.signatures).toHaveLength(1);
    }
    expect(log.mock.calls.join()).not.toContain(
      (JSON.parse(text) as Saved).keyPair.privateKey.d,
    );
  });

  it("never switches a workflow on or off", async () => {
    const { gql, jobs } = switchboard({
      off: workflow({}, { status: "DISABLED" }),
    });
    await run(gql).done;
    expect(jobs[0].actions.map((a) => a.type)).not.toContain(
      "SET_WORKFLOW_STATUS",
    );
  });

  it("carries on after a workflow it could not update, and says why", async () => {
    const { gql, jobs } = switchboard(
      { a: workflow(), b: workflow({}, { name: "Second" }) },
      { refuse: ["a"] },
    );
    const { done, log } = run(gql);
    await expect(done).resolves.toMatchObject({
      updated: ["Second"],
      failed: ["Notes"],
    });
    expect(jobs).toHaveLength(2);
    expect(log.mock.calls.join()).toMatch(
      /could not update "Notes": no access/,
    );
  });

  it("holds a workflow with unpublished edits, and writes nothing on a dry run", async () => {
    const edited = workflow({}, { name: "Edited" });
    edited.edges = [{ from: "t", to: "s" }];
    const { gql, jobs } = switchboard({ edited, old: workflow() });
    await expect(
      run(gql, undefined, { dryRun: true }).done,
    ).resolves.toMatchObject({ held: ["Edited"], updated: ["Notes"] });
    expect(jobs).toEqual([]);
  });

  it("refuses to sign as the Switchboard, or when it cannot tell", async () => {
    const text = keyText();
    const { key } = publisherFrom(text);
    for (const identity of [
      { address: null, key },
      { address: ADDRESS, key: "did:key:server" },
      { address: null, key: null },
      null,
    ]) {
      const { gql, jobs } = switchboard({ old: workflow() }, { identity });
      await expect(run(gql, text).done).rejects.toThrow(/Switchboard/);
      expect(jobs).toEqual([]);
    }
  });

  it("stops when the runtime never loads the vault's piece", async () => {
    const gql: Gql = () =>
      Promise.reject(new Error('Cannot query field "workflowRuntime"'));
    await expect(run(gql).done).rejects.toThrow(
      /has not loaded .*knowledge-vault.*workflowRuntime/,
    );
  });
});

describe("startWorkflowUpdates", () => {
  afterEach(() => vi.restoreAllMocks());

  it("finds its own Switchboard at PORT, then PUBLIC_URL, under BASE_PATH", () => {
    expect(ownGraphqlUrls({ PORT: "4001" })).toEqual([
      "http://127.0.0.1:4001/graphql",
    ]);
    expect(
      ownGraphqlUrls({
        PORT: "4001",
        PUBLIC_URL: "sb.example/",
        BASE_PATH: "/api/",
      }),
    ).toEqual([
      "http://127.0.0.1:4001/api/graphql",
      "https://sb.example/api/graphql",
    ]);
    expect(ownGraphqlUrls({ PORT: "auto" })).toEqual([]);
  });

  it("does nothing without a key", () => {
    const answer = vi.fn();
    const marks = {};
    expect(
      startWorkflowUpdates({ env: { PORT: "1" }, marks, answer }),
    ).toBeNull();
    expect(
      startWorkflowUpdates({
        env: { PORT: "1", [KEY_NAME]: "  " },
        marks,
        answer,
      }),
    ).toBeNull();
    expect(answer).not.toHaveBeenCalled();
  });

  it("runs once per process, after the Switchboard answers", async () => {
    const { gql, jobs } = switchboard({ old: workflow() });
    const env = { PORT: "4001", [KEY_NAME]: keyText() };
    const marks = {};
    const log = vi.fn();
    const connect = vi.fn(() => gql);
    const answer = (urls: string[]) => Promise.resolve(urls[0]);
    await startWorkflowUpdates({ env, marks, log, connect, answer });
    expect(connect).toHaveBeenCalledWith(
      "http://127.0.0.1:4001/graphql",
      expect.stringMatching(/^ey/),
    );
    expect(jobs).toHaveLength(1);
    expect(
      startWorkflowUpdates({ env, marks, log, connect, answer }),
    ).toBeNull();
  });

  it("logs an expired login at once instead of failing the start", async () => {
    const log = vi.fn();
    const answer = vi.fn();
    const env = {
      PORT: "1",
      [KEY_NAME]: keyText({
        credential: { expirationDate: "2020-01-02T00:00:00.000Z" },
      }),
    };
    await expect(
      startWorkflowUpdates({ env, marks: {}, log, answer }),
    ).resolves.toBeUndefined();
    expect(answer).not.toHaveBeenCalled();
    expect(log.mock.calls.join()).toMatch(
      /not updated: .*expired on 2020-01-02/,
    );
  });
});
