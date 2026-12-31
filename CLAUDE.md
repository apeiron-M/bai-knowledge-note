@AGENTS.md

Last checked against Powerhouse 6.3.0-dev.20 (2026-12-09). Three sections
describe how the stack itself behaves and need a new check after a stack bump:
what the local Switchboard loads from source, Connect's client modes, and
PGlite's planner statistics.

## Claude Code

- reactor-mcp tools are named `mcp__reactor-mcp__<tool>`.

## ⚠️ Toolchain: bun locally, node in the remote

**Local development uses `bun` exclusively.** `bun.lock` is the sole lockfile — running `npm install` or `pnpm install` generates a competing lockfile and can silently resolve different versions than the ones the team is running.

| Instead of (locally)               | Use                             |
| ---------------------------------- | ------------------------------- |
| `npm install`                      | `bun install`                   |
| `npm ci`                           | `bun install --frozen-lockfile` |
| `npm add <pkg>` / `pnpm add <pkg>` | `bun add <pkg>`                 |
| `npm run <script>`                 | `bun run <script>`              |
| `npx <cli>`                        | `bunx <cli>`                    |

**Scope: your local machine only.** bun is the *development* toolchain — installing dependencies and running scripts here. **The remote runtime is node**: the published package is consumed by a node Switchboard, which is what the `"node"` conditions in `exports` are for. Concretely:

- ❌ **Do not rewrite `node ...` invocations inside `package.json` scripts.** `build`, `prepack` and `graph-worker` call `node scripts/…` deliberately — they run in build and publish contexts that must stay node. The `npx dpdm` in `check-circular-imports` stays too. Leave all of them alone.
- ❌ **Do not use bun-only APIs (`Bun.*`, `bun:*` imports) in anything that ships in `dist/`.** Processors, subgraphs, document models and editors all execute under node on the remote Switchboard — a `Bun.file()` that works locally is a production crash.
- ✅ **Do use bun for** `bun install`, `bun run tsc|lint:fix|test`, `bun add`, and local scratch scripts.

The npm/pnpm/yarn install-and-run commands are blocked by a `deny` rule in `.claude/settings.json`, so a local slip fails loudly instead of quietly writing a second lockfile.

**Exception — read-only registry queries.** `npm view`, `npm info` and `npm diff` have no bun equivalent and touch nothing local. They stay allowed; use them freely to inspect published versions.

`ph use dev` and the other `ph-cli` commands already shell out to bun on their own — let them.

**The installed Powerhouse docs write `npm run <script>` and `npx <cli>`.** `AGENTS.md` says to follow those docs where this repo differs; that covers how the stack works, not the package manager. Run the same script with `bun run` / `bunx`.

## ⚠️ The local Switchboard loads subgraphs from source — `dist/` is what gets published

`bun run vetra` starts the Switchboard in dev mode (`defaultVerb: "dev"` in
`hosts/vetra/host.js`). In that mode it loads this project's
`document-models/`, `subgraphs/` and `processors/` from source through Vite and
watches them, so a saved change is served without a build and without a
restart. Older stacks loaded subgraphs from `dist/` and needed both; that rule
no longer applies locally.

Run on 6.3.0-dev.19 and again on 6.3.0-dev.20 with a subgraph: a change to
`subgraphs/http/index.ts` was served about 5 s after the save, and the
Switchboard logged `Replaced /graphql/http subgraph`.

- **The route answers 404 for a second or two while it is replaced.** A request
  in that window fails; the subgraph is not gone.
- **A file that fails to load does not replace anything.** The loader reports
  the error in the Switchboard log and the last version that loaded keeps
  serving. If a change seems to have no effect, read the log for the load error
  before debugging the code.
- **A REST route is replaced with its subgraph only when the old instance
  disposed it.** `HttpSubgraph.onDisconnect` disposes the routes
  `registerHttpRoutes` returned; before 1.0.54-dev.67 it did not, the new
  instance's registration threw (`[http] route registration skipped: Route …
  is already registered`), and the old handlers kept serving the old code. A
  subgraph that registers routes keeps their handles and disposes them the same
  way. The convert subgraph registers its routes once per scope on purpose
  (`registerConvertRoutes`): a change to a convert route needs a restart.

The subgraph reload and the route reload were run. The second point and the
watcher for `processors/` come from reading the loader
(`@powerhousedao/reactor-api`, `dist/src/packages/vite-loader.mjs`).

`bun run build` is still needed for whatever reads `dist/`:

- **The published package.** A deployed Switchboard loads it through
  `package.json`'s `exports` (`./subgraphs` is `dist/node/subgraphs/index.mjs`).
  `ph publish` builds in `prepublishOnly`, and `prepack` runs
  `scripts/check-server-build.mjs`.
- **`scripts/audit-replay-drift.mjs`**, which replays through
  `dist/node/document-models`.
- **The piece** in `pieces/`: `pieces/index.ts` names its module as
  `dist/node/pieces/knowledge-vault/index.mjs`.

## ⚠️ Reactor client: write through `write`; check the caller the stack's way

Since Powerhouse 6.3 the reactor client's own write methods (`create`,
`execute`, `executeBatch`, `createDocumentInDrive`, `deleteDocument(s)`,
`rename`, the relationship methods) are deprecated: each logs
`IReactorClient.<name> is deprecated` once per process. A write goes through
the write half and returns a handle:

```ts
const doc = await (await client.write.create(draft)).document();          // was client.create(draft)
const added = await (await client.write.drives.addFile(driveId, draft, folderId)).document();
await (await client.write.execute(id, "main", actions)).readable;         // was client.execute(...)
const handles = await client.write.deleteDocuments(ids);
await Promise.all(handles.map((handle) => handle.readable));              // was client.deleteDocuments(ids)
```

`executeAsync`, `waitForJob`, the reads and `client.drives` are not deprecated.
The page for this is
`node_modules/@powerhousedao/ph-cli/dist/docs/03-documents-and-drives/02-reactor-client-reference.md`.

Where this package's code gets its client:

| Code | Reads | Writes |
| --- | --- | --- |
| REST routes (`subgraphs/http`) | `deps.reactorClient` | `deps.reactorClient.write`. A route runs outside a GraphQL request, so it has no `request.clients`; the subgraph's deprecated `reactorClient` is the only client that can write there (`docs/upstream-bugs-6.3.0-dev.20.md` #2). |
| GraphQL resolvers (`subgraphs/knowledge-graph`) | `readerOf(subgraph)` (helpers/db.ts) | none |
| The graph indexer (factory and automation) | `module.read` | `module.dispatch` (`execute`, `createInDrive`): it answers once the write is accepted, so the automation waits on `read.waitForJob` |
| Editors | reactor-browser's hooks, or `editors/shared/remote-reactor.ts` | dispatches, and the helpers in `editors/shared/remote-reactor.ts`, go through the vault's `GraphQLReactorClient` (`editors/shared/vault-client.ts`), which signs each action as the signed-in user. Never send a raw GraphQL mutation from an editor: a 6.4 host refuses a caller's write nobody signed |

How a caller is checked:

- **GraphQL resolvers** call `subgraph.assertCanRead` / `assertCanWrite` on the
  drive, through `withDriveGuards` (`subgraphs/knowledge-graph/resolvers.ts`).
  That is the stack's own check and it is right under every policy
  (`OPEN`, `ADMIN_ONLY`, `DOCUMENT_PERMISSIONS`).
- **REST routes** have no `assertCan*` (they run outside a GraphQL request).
  They check with `subgraphs/http/lib/authorize.ts`: a verified bearer, then
  `authorizationService.canRead` / `canWrite` / `canManage` on the canonical
  id.
- **Do not filter rows with `subgraph.indexAccess` / `readableFilter` /
  `applyReadableFilter` yet.** They read the stack's readable-documents read
  model, which does not start under `DOCUMENT_PERMISSIONS` on 6.3.0-dev.20 and
  then matches no row for anyone but a listed admin
  (`docs/upstream-bugs-6.3.0-dev.20.md`). The vault grants access on the drive,
  and its guards check the drive.

## ⚠️ The browser vault (`browser/`) is for knowledge-vault-landing only

`browser/` runs the whole vault inside a web page (engine, graph index, REST
routes, and file conversion on docling.rs's WebAssembly build) for the landing
site's **Try on web** (`../knowledge-vault-landing`). Nothing else runs it:

- **The Switchboard, Connect and the desktop app convert files through the
  Docling service behind `subgraphs/convert`** (the HTTP API), as before. Never
  route them to `docling.rs-wasm` or to the in-page engine.
- **Reach the browser vault only through `loadBrowserVault()`**, which imports
  `#browser-vault` (package.json `"imports"`). A browser build resolves that to
  `browser/index.ts`; the server build resolves it to `browser/unavailable.ts`,
  which refuses to load. Never import `browser/*` or `docling.rs-wasm` from
  `index.ts`, `editors/`, `subgraphs/`, `processors/` or `document-models/`.
- **Why:** the server build lists every package that needs a WebAssembly module
  or a native addon in `dist/powerhouse.manifest.json`'s `externalDependencies`,
  and the Switchboard's registry loader refuses the subgraphs and processors of a
  package whose externals it has not installed. 1.0.54-dev.41 carried the
  browser vault into the server build: the cloud vault loaded its document models
  only (no `knowledgeGraph*`, no REST routes, no graph indexer) and Connect could
  not open the drive.
- **Enforced:** `scripts/check-server-build.mjs` runs after `ph-cli build` and
  in `prepack`. It fails on any `externalDependencies`, a `docling.rs-wasm`
  import in `dist/node`, an unresolved `#browser-vault`, or a browser build that
  lost the vault.

## ⚠️ Test the vault in Connect's replicating mode too — Vetra Studio runs the other one

Vetra Studio runs Connect as a remote client, and there the vault's
remote-first layer (`editors/knowledge-vault/lib/remote-first.ts`) stands down.
The mode is no longer a `reactorClient` setting in `powerhouse.config.json`: it
follows from the host's `reactor.backends`. `hosts/vetra/host.js` gives Studio
one `remote` backend, and the table in `hosts/README.md` lists every case.
knowledge-vault.vetra.io runs Connect replicating (`in-process`/`worker`):
there that layer sends the vault's reads and writes to the Switchboard
through a proxy over Connect's client. A Connect upgrade that changes which
client methods its hooks call breaks only that mode, and Studio never shows
it. On 6.2.3-dev.90 the router's node lookup (`read.drives`) and every editor
dispatch (`write.execute`) fell through to the empty local replica: no vault
document opened (its id appeared in the URL and vanished), and edits went
nowhere.

- `editors/knowledge-vault/lib/remote-first.halves.test.ts` runs the
  reactor-browser functions Connect calls (`getDriveNode`, `loadDriveNodes`,
  `dispatchActions`) against that proxy. It fails when a Connect release moves
  them again: keep it green on every stack bump, and extend it when Connect
  starts calling a new client method.
- By hand after a stack bump: open the vault in Studio with
  `?reactorClient=in-process`, open a source and a note, edit one, reload, and
  check the edit stayed; `?reactorClient=remote` switches back. The console
  line `[RemoteFirst] Sync channel … neutralised` confirms the mode. The
  parameter still selects the client on 6.3.0-dev.20.

## ⚠️ On a phone the sidebar is a drawer: keep a view's top row clear of its button

On a phone (`usePhone`, which goes by the window: Connect's bar leaves with the
drawer, and the frame's own width changes with it) and in any frame below 640 px
(`DRAWER_BELOW`, `VaultShell.tsx`) there is no sidebar column: a floating menu
button sits at the top left of the content, and it or a swipe to the right opens
the sidebar as a drawer, which is only in the page while it is open (the
landing's Try on web tour finds controls by their size). The shell sets
`--vault-menu-gap` (40 px; 0 everywhere else), and every view's top row makes
room with it: `padding-left: calc(16px + var(--vault-menu-gap, 0px))`, or the
library pages' `.lib-head > h1` margin. A new view that puts something at its
top left must do the same, or the button covers it. `useVaultLayout().drawer`
tells a component it is on a phone (the chat compacts its header and drops the
sheet's margins). `VaultShell.drawer.test.tsx` covers the drawer.

- On a phone the drawer is the only way to Connect's other apps. So the button
  is there on every screen, also over an editor with a rail of its own (the
  scope of work, `sidebarHidden`). Where there is no shell (`AuthGate`: signed
  out, no access, unreachable) Connect's bar stays.
- `editors/knowledge-vault/lib/phone/` is shared, the same in every workOS app:
  don't change it for the vault alone.
- Anything picked in the sidebar closes the drawer (`picks` in
  `VaultSidebar.tsx`), also the place the reader is in already.
- What uses a sideways finger itself needs nothing if it scrolls sideways or has
  `touch-action: none`. A dialog drawn inside a view gets `data-own-touch`
  unless it has `role="dialog"`, or a swipe opens the drawer behind it.

## ⚠️ PGlite stores never get planner statistics — run `ANALYZE` after big growth

PGlite has no autovacuum, and the stack's store maintenance runs `VACUUM` and
`CHECKPOINT` but never `ANALYZE` (found on 6.2.3-dev.90, still so on
6.3.0-dev.20), so `.ph/reactor-storage` and
`.ph/read-storage` plan every query from Postgres defaults. On 2026-11-02 that
made the sync outbox rebuild after each restart take ~350 s at 100% of the
reactor store's thread — every read and write waited — where 6 s was enough
once statistics existed. Symptom: the first write after `ph vetra` starts is
slow for minutes, then everything is fast.

With the Switchboard stopped: `node scripts/analyze-stores.mjs --apply` (under
a second per store; statistics persist in the store). Re-run after a large
import. Dead sync remotes feed the same rebuild:
`node scripts/prune-sync-remotes.mjs --stale-days 7 --apply`. Details:
`docs/upstream-bugs-6.2.3-dev.90.md`.

## Ordinal holes in the operation index — resolved upstream

`operation_index_operations.ordinal` is a Postgres `serial`; a rolled-back write
consumes a number that never gets a row, which is normal. Before `6.2.3-dev.4`
the attachment reference read model crashed the next boot on such a hole
(`read model cannot advance past missing ordinal N`); `dev.4` parked it at the
gap; since **`6.2.3-dev.33`** read models move a contiguous cursor and a
*settled watermark* recognises a permanent hole and moves past it, so nothing
stalls and nothing re-reads the tail. The repair scripts
(`repair-ordinal-gap.mjs`, `repair-read-model-checkpoint.mjs`) edited the old
checkpoint and were removed on 2026-10-06 — do not resurrect them from git
history against a dev.33+ store.

History: `docs/upstream-bugs-6.2.2-dev.85.md` (#6 and the `dev.4` status
section); the upstream change is `ae8859131` (read-model contiguous catch-up).

## ⚠️ Document models and subgraphs: their files are the source

The 12 document models and the 4 subgraphs were converted with `ph migrate` on
2026-12-09 (stack 6.3.0-dev.19), because 6.4 removes the legacy forms. There is
no `<name>.json`, no `gen/` folder and no `schema.graphql` any more, and no
codegen step writes a model's code. **Do not recreate those files, and do not
dispatch `SET_STATE_SCHEMA` / `SET_OPERATION_SCHEMA` / `SET_OPERATION_REDUCER`
against a model document: nothing reads it.** `backup-documents/*.phd` and
`scripts/rebuild-model-from-phd.mjs` are what the models were generated from
before the conversion; they are history.

Read the docs installed with ph-cli before changing a model or a subgraph:
`node_modules/@powerhousedao/ph-cli/dist/docs/02-document-models/` and
`06-subgraphs/`.

Where a model's parts live, under `document-models/<name>/`:

| File | Holds |
| --- | --- |
| `v<n>/definition.ts` | The state, the metadata and every operation input, declared with `defineDocumentModel` and the `ph` builders. |
| `v<n>/modules/<module>.ts` | The module's operations: each one's errors and its reducer. |
| `v<n>/version.ts` | The version and the modules it lists. |
| `v<n>/schema.ts`, `v<n>/names.ts` | The types, zod schemas, actions, creators and utils the generated code used to export, under the same names. Editors and subgraphs import them. |
| `v<n>/reducers/`, `v<n>/tree-utils.ts`, `v<n>/custom.ts` | Hand-written helpers that sat under `v<n>/src/`. |
| `family.ts`, `index.ts`, `upgrades/` | Every version materialized, the exports, and the upgrade manifest. |

After a change to a model:

- `bunx ph-cli model check`, `bun run tsc`, `bun run test:coverage` (reducers
  stay at 95%: the coverage paths are `v*/modules/`, `v*/reducers/` and
  `v*/tree-utils.ts`).
- A change to a reducer of a version that has documents in a vault also needs
  the replay check, `node scripts/audit-replay-drift.mjs --drive <id>` after
  `bun run build`: the reactor replays a document's history through the current
  reducers when it writes.
- **A value import may not point back at the model's own entry.** With this
  project's `verbatimModuleSyntax`, `import { type X } from "../names.js"` keeps
  a runtime import, and from a module file that closes a load-time cycle
  (`TypeError: Cannot read properties of undefined (reading 'reducer')`). Write
  `import type { X }`. This is what stopped scope-of-work's conversion.

### The knowledge-graph subgraph has two hosts

`subgraphs/knowledge-graph/` is served by the Switchboard (`index.ts`, a
`Subgraph` class at `/graphql/knowledge-graph`) and by the in-page vault
(`browser/knowledge-graph.ts`), which cannot load that class. Both build the
subgraph from the same two files:

- `entries.ts` declares every root field and computed field. It imports
  `@powerhousedao/reactor-api` as types only.
- `resolvers.ts` holds the one resolver map, with `withDriveGuards` around
  every `Query` and `Mutation` field.

**Never write a resolver inside an entry.** Add the function to the map in
`resolvers.ts` and the entry with `resolve: resolver("Type", "field")`; an entry
that resolves by itself runs without the drive guard. `schema.test.ts` fails
when the entries and the map do not cover each other. `ph migrate` copies
resolver bodies into the class, which is why this subgraph was converted by
hand around its schema translation.

The route was `/graphql/knowledgeGraph` up to 1.0.54-dev.64. A `Subgraph`
class's name is its route and must be kebab-case, so the old route is gone
from the Switchboard. The fields on the supergraph (`/graphql`) did not change.

An editor and a Switchboard do not always run the same package version (the
desktop app against a cloud vault, a tab open across a deployment), so **every
request to the subgraph goes through `fetchKnowledgeGraph`**
(`editors/shared/knowledge-graph-route.ts`): it retries a 404 on the other
route and remembers which one answered. A plain `fetch` of
`resolveKnowledgeGraphEndpoint()` works only against a Switchboard on this
side of the rename. An editor built before the rename has no such fallback and
loses its graph queries against an upgraded Switchboard until it is updated.

## ⚠️ Versioning a document model (breaking state changes)

**A state change that existing documents cannot satisfy — a new non-nullable
field, a narrowed enum — MUST go in a new version (`v<n+1>/`).** Changing the
schema in place leaves the reactor with one version number describing two
shapes, and every document created before the change breaks in its editor:

```
ZodError: state.global.<field> — expected array, received undefined
```

That error cannot heal itself. Reads are a raw `jsonb` snapshot read of
`reactor."DocumentSnapshot".content` (the reducer never runs at read time),
`initialState` is the *same object* as `state`, and a document's initial values
are frozen at creation into its `UPGRADE_DOCUMENT(fromVersion: 0)` operation —
so editing the document does not add the field and neither does a cold rebuild.

### Adding the version

No command adds a version, and nothing is generated. The steps are in
`node_modules/@powerhousedao/ph-cli/dist/docs/02-document-models/07-add-a-version.md`;
in short:

1. Copy `document-models/<name>/v<n>/` to `v<n+1>/`. Set `version` in the
   copy's `definition.ts`, rename the version's export in its `version.ts`, and
   point the copied tests at the new version. Leave `v<n>/` exactly as it is:
   documents that are not upgraded yet are still reduced with it.
2. Make the change in `v<n+1>/definition.ts` and `v<n+1>/modules/`.
3. Write `upgrades/v<n+1>.ts`. Migrate **both `state` and `initialState`**
   (replay starts from the stored `initialState`), keep existing data, and keep
   it pure: no dates, random values or I/O.
4. Register it: `upgrades/index.ts` (`supportedVersions` and the transition),
   `family.ts` (the list of versions) and the model's `index.ts` (the new
   `<Name>V<n+1>` export, and `<Name>` pointing at it). Then
   `bunx ph-cli generate document-model --all` updates the barrels in
   `document-models/`.
5. `bunx ph-cli model check`, `git diff document-models/`, then `bun run tsc`,
   `test:coverage`, `build`.

### Migrating the live documents

There is no `upgradeDocument` GraphQL mutation, but `execute` accepts arbitrary
actions, so `UPGRADE_DOCUMENT` can be dispatched against any Switchboard:

```bash
node scripts/upgrade-documents.mjs --drive <id> --type bai/source --expect attachments          # dry run
node scripts/upgrade-documents.mjs --drive <id> --type bai/source --expect attachments --apply
```

`ActionInput` needs `id`, `scope`, `input`, and — despite the name —
`timestampUtcMs` must be an **ISO-8601 string**, not epoch milliseconds.
Upgrading is idempotent: a document already at the target version succeeds
unchanged. Record each run in `docs/migrations/<date>-<slug>.md`.
