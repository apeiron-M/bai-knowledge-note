/**
 * The vault's own Switchboard client: the one `GraphQLReactorClient` per
 * Switchboard that the vault's writes go through.
 *
 * Two kinds of write use it. Editor dispatches reach it through the hybrid
 * client remote-first installs (`editors/knowledge-vault/lib/remote-first.ts`),
 * and the vault's create, folder, mutate and delete helpers
 * (`remote-reactor.ts`) call it directly. One client for both means one
 * realtime socket per Switchboard and one place where a write is signed.
 *
 * Why a client and not raw GraphQL: the client signs every action it pushes
 * as the signed-in Renown user (`ambientRenownSigner`, read per push), and a
 * Powerhouse 6.4 host refuses a caller's write that nobody signed. On 6.3 the
 * same client creates and deletes through the Switchboard's own mutations; on
 * 6.4 it signs those too (`signedDelete`, and a create it builds and signs
 * itself), so the helpers need no change at the upgrade.
 */
import {
  GraphQLReactorClient,
  createClient,
  isGraphQLReactorClient,
  makeAuthMiddleware,
} from "@powerhousedao/reactor-browser";
import type { DocumentModelModule } from "document-model";
import * as vaultModels from "../../document-models/index.js";
import { getBearerToken } from "./authed-fetch.js";
import { isDesktopHost } from "./host-config.js";
import { notifyRequestError } from "./notify.js";
import { resolveReactorEndpoint } from "./subgraph-endpoint.js";

/**
 * The vault's document-model modules, for the client to sign BATCHES.
 *
 * `GraphQLReactorClient` signs every push with the logged-in Renown user's
 * key (resolved per push from `window.ph.renown`), and signing action N+1 of
 * a batch needs the state action N leaves behind — which only the document's
 * own reducer can predict. Without the modules a multi-action dispatch from a
 * logged-in user throws before the mutation ("a batch that cannot be
 * predicted must fail, never be downgraded to unsigned"). The client gets
 * these and every model Connect has loaded — see `vaultClientModels`.
 */
const VAULT_DOCUMENT_MODELS: readonly DocumentModelModule<any>[] = (
  Object.values(vaultModels) as unknown[]
).filter(
  (m): m is DocumentModelModule<any> =>
    typeof m === "object" &&
    m !== null &&
    "documentModel" in m &&
    "reducer" in m,
);

type PHSlots = {
  reactorClient?: unknown;
  vetraPackageManager?: {
    packages?: readonly { documentModels?: readonly DocumentModelModule<any>[] }[];
  };
};

function phSlots(): PHSlots {
  return (globalThis as { window?: { ph?: PHSlots } }).window?.ph ?? {};
}

/**
 * The models the vault's client signs batches with: the vault's own, then
 * every model Connect has loaded. The hybrid this client sits behind carries
 * EVERY document's writes in this Connect, not only the vault's: Workflow
 * Studio publishing a workflow in another drive sends a batch, and with the
 * vault's models alone it threw "Unknown document model version:
 * powerhouse/workflow v1 (no module for this document type)". Read on every
 * push, so a package Connect loads later counts too.
 */
export function vaultClientModels(): readonly DocumentModelModule<any>[] {
  const loaded = (phSlots().vetraPackageManager?.packages ?? []).flatMap(
    (pkg) => pkg.documentModels ?? [],
  );
  return loaded.length ? [...VAULT_DOCUMENT_MODELS, ...loaded] : VAULT_DOCUMENT_MODELS;
}

/** The vault's own Switchboard client, authenticated per request with the Renown bearer. */
function buildVaultClient(endpoint: string): GraphQLReactorClient {
  // Every read and push this client makes must carry the caller's identity.
  // GraphQLReactorClient signs the *actions* it pushes with the Renown user's
  // key, but that is provenance on the payload, not authentication of the
  // request -- so without this middleware the client calls anonymously and a
  // protected document answers FORBIDDEN, which is what broke boot's
  // hydrateDriveSnapshot. The provider is resolved per request, so a login
  // after the client was built is picked up.
  // The SDK wrapper sees every call this client makes, which is the only place
  // that covers all of them: each document editor dispatches through here, and
  // a refusal surfaced by the caller is a refusal most callers swallow. Auth
  // runs first so the request is authenticated; reporting wraps it so a
  // rejection is announced before it propagates.
  const withAuth = makeAuthMiddleware(getBearerToken);
  const sdk = createClient(endpoint, async (action, op, type, vars) => {
    try {
      return await withAuth(action, op, type, vars);
    } catch (err) {
      notifyRequestError(err);
      throw err;
    }
  });
  return new GraphQLReactorClient({
    url: endpoint,
    graphqlClient: sdk,
    documentModels: vaultClientModels,
  });
}

const clients = new Map<string, GraphQLReactorClient>();

/**
 * The vault's client for the Switchboard at `endpoint` (its `/graphql` URL),
 * built on first use and kept for the page's life. Nothing disposes it: a
 * client holds no socket until something waits on a write or subscribes.
 */
export function vaultClientFor(endpoint: string): GraphQLReactorClient {
  let client = clients.get(endpoint);
  if (!client) {
    client = buildVaultClient(endpoint);
    clients.set(endpoint, client);
  }
  return client;
}

/**
 * The client a vault write goes through when no editor dispatch carries it.
 *
 * A declared desktop host installs its own Switchboard client, with its own
 * auth and its own signer, and remote-first reuses it; so does this. Anywhere
 * else it is the vault's client for the Switchboard the vault talks to.
 */
export function vaultWriteClient(): GraphQLReactorClient {
  const slot = phSlots().reactorClient;
  if (isDesktopHost() && isGraphQLReactorClient(slot)) return slot;
  return vaultClientFor(resolveReactorEndpoint());
}
