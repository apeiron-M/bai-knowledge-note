import { PGlite } from "@electric-sql/pglite";
import {
  HardenedPGliteDialect,
  IN_MEMORY_PGLITE_STORAGE_FACTS,
  ReactorBuilder,
  ReactorClientBuilder,
} from "@powerhousedao/reactor";
import {
  AuthorizationPolicy,
  ReactorSubgraph,
} from "@powerhousedao/reactor-api";
import { driveDocumentModelModule } from "@powerhousedao/shared/document-drive";
import {
  MemoryKeyStorage,
  RenownCryptoBuilder,
  RenownCryptoSigner,
} from "@renown/sdk";
import type { DocumentModelModule } from "document-model";
import { buildASTSchema } from "graphql";
import { Kysely } from "kysely";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { createCoreGraphQLService } from "../../browser/core-graphql.js";
import {
  attachResolvers,
  execute,
  type GraphQLBody,
  type ResolverMap,
} from "../../browser/graphql-runtime.js";
import { documentModels } from "../../document-models/document-models.js";
import { spyStatements } from "../helpers/spy-statements.js";
import { mountHook, update } from "../../editors/shared/test/mount-hook.js";
import { AuthGate } from "../../editors/knowledge-vault/components/AuthGate.js";

const session = vi.hoisted(() => ({
  driveId: "",
  address: undefined as string | undefined,
}));

vi.mock("@powerhousedao/reactor-browser", async (original) => ({
  ...(await original<object>()),
  useSelectedDriveId: () => session.driveId,
  useSelectedDriveSafe: () => [undefined],
  ambientRenownTokenProvider: () => Promise.resolve(session.address),
  RenownAuthButton: () => null,
}));
vi.mock("../../editors/shared/use-vault-identity.js", () => ({
  useVaultIdentity: () => ({
    address: session.address,
    ensName: undefined,
    hosted: false,
  }),
}));
vi.mock("../../editors/shared/notify.js", () => ({
  notifyUnauthorized: () => {},
}));

const MEMBER = "0xmember";
const pglite = new PGlite();
const statements: string[] = [];
const readers = new Set<string>();
const policy = { open: false };

/** The Switchboard's own resolvers, on a reactor whose database notes down every statement. */
async function startSwitchboard() {
  // PGlite takes the stand-in window for a browser's.
  Object.assign(window, { encodeURIComponent });
  const models = [
    driveDocumentModelModule,
    ...documentModels,
  ] as unknown as DocumentModelModule[];
  const spied = spyStatements(
    pglite,
    statements,
  ) as unknown as ConstructorParameters<typeof HardenedPGliteDialect>[0];
  const crypto = await new RenownCryptoBuilder()
    .withKeyPairStorage(new MemoryKeyStorage())
    .build();
  const { client, reactor } = await new ReactorClientBuilder()
    .withSigner({ signer: new RenownCryptoSigner(crypto, "test") })
    .withReactorBuilder(
      new ReactorBuilder()
        .withDocumentModelSources(models)
        .withKysely(new Kysely({ dialect: new HardenedPGliteDialect(spied) }))
        .withStorageFacts(IN_MEMORY_PGLITE_STORAGE_FACTS),
    )
    .buildModule();
  const subgraph = new ReactorSubgraph({
    reactorClient: client,
    readClient: client,
    authorizationService: {
      config: { admins: [], policy: AuthorizationPolicy.DOCUMENT_PERMISSIONS },
      isSupremeAdmin: () => policy.open,
      canRead: (_id: string, address?: string) =>
        Promise.resolve(address !== undefined && readers.has(address)),
    },
  } as unknown as ConstructorParameters<typeof ReactorSubgraph>[0]);
  const schema = attachResolvers(
    buildASTSchema(subgraph.typeDefs),
    subgraph.resolvers as ResolverMap,
  );
  const drive = async (notes: number) => {
    const { header } = await client.drives.create({
      global: { name: "Vault", icon: null },
    });
    const note = models.find(
      (m) => m.documentModel.global.id === "bai/knowledge-note",
    );
    for (let i = 0; i < notes; i++)
      await client.drives.addFile(header.id, note!.utils.createDocument());
    return header.id;
  };
  return {
    client,
    reactor,
    schema,
    drives: { small: await drive(1), large: await drive(6) },
  };
}

let board: Awaited<ReturnType<typeof startSwitchboard>>;
/** What each request cost the database. */
let costs: number[] = [];
let answer: (
  body: GraphQLBody,
  address: string | undefined,
) => Promise<unknown>;

beforeAll(async () => {
  board = await startSwitchboard();
}, 60_000);
afterAll(async () => {
  await board.reactor.kill().completed;
  await pglite.close();
});

beforeEach(() => {
  costs = [];
  policy.open = false;
  readers.clear();
  readers.add(MEMBER);
  session.driveId = board.drives.small;
  session.address = MEMBER;
  answer = (body, address) =>
    execute(board.schema, body, { user: address ? { address } : undefined });
  // One request at a time, so that each is charged for its own statements only.
  let last: Promise<unknown> = Promise.resolve();
  vi.stubGlobal(
    "fetch",
    (_url: string, init: { body: string; headers: Record<string, string> }) => {
      const response = last.then(async () => {
        const before = statements.length;
        const result = await answer(
          JSON.parse(init.body) as GraphQLBody,
          init.headers.Authorization?.slice("Bearer ".length),
        );
        costs.push(statements.length - before);
        return new Response(JSON.stringify(result));
      });
      last = response;
      return response;
    },
  );
});

async function openVault() {
  const view = await mountHook(
    () => AuthGate({ children: "THE VAULT" }),
    undefined,
  );
  const page = () => renderToStaticMarkup(view.current());
  await vi.waitFor(() => expect(page()).not.toContain("Opening the vault"));
  return { ...view, page };
}

/** The card's own button, pressed. */
function press(element: ReactElement, label: string): void {
  const find = (node: unknown): (() => void) | undefined => {
    if (Array.isArray(node)) return node.map(find).find(Boolean);
    const props = (
      node as ReactElement<{ children?: unknown; onClick?: () => void }> | null
    )?.props;
    if (!props) return undefined;
    return props.children === label ? props.onClick : find(props.children);
  };
  find(element)!();
}

it("opens a large vault for as few database reads as a small one", async () => {
  expect((await openVault()).page()).toBe("THE VAULT");
  const small = costs[0];
  costs = [];
  session.driveId = board.drives.large;
  expect((await openVault()).page()).toBe("THE VAULT");
  // The rights are a stand-in here; asking for the drive itself cost 13 and 23.
  expect([small, costs[0]]).toEqual([5, 5]);
});

it("refuses somebody with no grant, and shows the address to send", async () => {
  session.address = "0xstranger";
  const page = (await openVault()).page();
  expect(page).toContain("have access to this vault");
  expect(page).toContain("0xstranger");
});

it("asks a visitor who is not signed in to sign in", async () => {
  session.address = undefined;
  expect((await openVault()).page()).toContain("Sign in to open this vault");
});

it("asks for a new sign-in when it has run out, believes only the second refusal, and opens once it counts", async () => {
  const { fetch } = globalThis;
  let refusals = 1;
  const ended = () =>
    new Response('{"error":"Credentials no longer valid"}', { status: 401 });
  vi.stubGlobal("fetch", (...call: Parameters<typeof fetch>) =>
    refusals-- > 0 ? Promise.resolve(ended()) : fetch(...call),
  );
  const reload = vi.fn();
  const kept = new Map<string, string>();
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), { hidden: false }),
  );
  vi.stubGlobal("location", { reload });
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => kept.set(key, value),
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "setInterval"] });
  const open = async () => {
    const opened = openVault();
    await vi.advanceTimersByTimeAsync(5_000);
    return (await opened).page();
  };
  expect(await open()).toBe("THE VAULT");
  refusals = Infinity;
  const page = await open();
  expect(page).toContain("Your sign-in has run out");
  expect(page).not.toContain("administrator");
  await vi.advanceTimersByTimeAsync(20_000);
  expect(reload).not.toHaveBeenCalled();
  refusals = 0;
  await vi.advanceTimersByTimeAsync(5_000);
  vi.useRealTimers();
  await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
});

it("asks the server again on Check again, both when access was given and when it was taken", async () => {
  readers.clear();
  const { page, current } = await openVault();
  expect(page()).toContain("have access to this vault");
  readers.add(MEMBER);
  await update(() => press(current(), "Check again"));
  await vi.waitFor(() => expect(page()).toBe("THE VAULT"));
  readers.clear();
  expect((await openVault()).page()).toContain("have access to this vault");
});

it("does not open a drive that is not on the server", async () => {
  policy.open = true;
  session.driveId = "gone";
  const page = (await openVault()).page();
  expect(page).toContain("open this vault");
  expect(page).toContain("It may have been deleted or moved.");
  expect(page).not.toContain("Document not found");
});

it("opens the vault that lives in the browser", async () => {
  const core = createCoreGraphQLService(board.client, []);
  answer = (body) => core.execute(body);
  expect((await openVault()).page()).toBe("THE VAULT");
});
