@AGENTS.md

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

- ❌ **Do not rewrite `node ...` invocations inside `package.json` scripts.** `build`, `prepack` and `vetra` shell out to `node` deliberately — they run in build, publish and deploy contexts that must stay node. The `npx dpdm` in `check-circular-imports` stays too. Leave all of them alone.
- ❌ **Do not use bun-only APIs (`Bun.*`, `bun:*` imports) in anything that ships in `dist/`.** Processors, subgraphs, document models and editors all execute under node on the remote Switchboard — a `Bun.file()` that works locally is a production crash.
- ✅ **Do use bun for** `bun install`, `bun run tsc|lint:fix|test`, `bun add`, and local scratch scripts.

The npm/pnpm/yarn install-and-run commands are blocked by a `deny` rule in `.claude/settings.json`, so a local slip fails loudly instead of quietly writing a second lockfile.

**Exception — read-only registry queries.** `npm view`, `npm info` and `npm diff` have no bun equivalent and touch nothing local. They stay allowed; use them freely to inspect published versions.

`ph use dev` and the other `ph-cli` commands already shell out to bun on their own — let them.

## ⚠️ Subgraph changes need `bun run build` — `ph vetra --watch` does not cover them

The Switchboard loads this package's subgraphs through `package.json`'s
`exports["./subgraphs"]`, which points at **`dist/node/subgraphs/index.mjs`** —
built output, not source. Vetra's watcher rebuilds document models and editors
on save, but a change under `subgraphs/` (a new query, a resolver fix, a guard)
is invisible to the running Switchboard until you:

1. `bun run build`
2. restart the Switchboard (`ph vetra`)

Forgetting this is silent: the old subgraph keeps serving, `tsc` and tests
pass against the new source, and nothing says the two disagree. It has bitten
this project twice — a new subgraph "wouldn't register", and an authorization
wrapper "stopped working" — and both were the same cause. If a subgraph change
seems to have no effect, check `dist/` before debugging the code.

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

Vetra Studio runs Connect as a remote client (`reactorClient: "remote"` in
`powerhouse.config.json`), and there the vault's remote-first layer
(`editors/knowledge-vault/lib/remote-first.ts`) stands down.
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
  line `[RemoteFirst] Sync channel … neutralised` confirms the mode.

## ⚠️ On a phone the sidebar is a drawer: keep a view's top row clear of its button

Below a 640 px frame (`DRAWER_BELOW`, `VaultShell.tsx`) there is no sidebar
column: a floating menu button sits at the top left of the content and opens
the sidebar as a drawer, which is only in the page while it is open (the
landing's Try on web tour finds controls by their size). The shell sets
`--vault-menu-gap` (40 px; 0 everywhere else), and every view's top row makes
room with it: `padding-left: calc(16px + var(--vault-menu-gap, 0px))`, or the
library pages' `.lib-head > h1` margin. A new view that puts something at its
top left must do the same, or the button covers it. `useVaultLayout().drawer`
tells a component it is on a phone (the chat compacts its header and drops the
sheet's margins). `VaultShell.drawer.test.tsx` covers the drawer.

## ⚠️ PGlite stores never get planner statistics — run `ANALYZE` after big growth

PGlite has no autovacuum, and the stack's store maintenance runs `VACUUM` and
`CHECKPOINT` but never `ANALYZE` (6.2.3-dev.90), so `.ph/reactor-storage` and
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

## ⚠️ NEVER hand-edit `<name>.json` or `schema.graphql`

`document-models/<name>/<name>.json` and `document-models/<name>/v<n>/schema.graphql` are **derived
artifacts**, exactly like `gen/`. The document model **document** in the reactor is the source of
truth; Vetra's codegen writes these files from it. Editing them by hand appears to work until the
next regeneration silently overwrites the edit.

**ALL schema changes — state schema, operation input schemas, reducers, model metadata — MUST be
dispatched via MCP against the document model document.**

### Getting the document model into the reactor

The source documents are committed under `backup-documents/`, one per model:

- `KnowledgeNote.phd`, `Moc.phd`, `Source.phd`, `Observation.phd`, `Tension.phd`,
  `ResearchClaim.phd`, `Derivation.phd`, `HealthReport.phd`, `PipelineQueue.phd`,
  `KnowledgeGraph.phd`, `VaultConfig.phd`

If `getDocuments({ parentId: "vetra-{hash}" })` returns an empty list, the model is not loaded.
**Ask the user to import the relevant `backup-documents/<Model>.phd` into the `vetra-{hash}` drive**
(drag & drop in Connect) and to provide its document id. Do **not** work around an empty drive by
editing `<name>.json` directly.

### Dispatching the change

1. `getDocumentModelSchema({ type: "powerhouse/document-model" })` — confirm the input shape of each
   operation before dispatching (`SET_STATE_SCHEMA` takes `{ scope, schema }`,
   `SET_OPERATION_SCHEMA` / `SET_OPERATION_REDUCER` take `{ id, ... }` keyed by **operation id**,
   which you read from the document's `specifications[0].modules[].operations[].id`).
2. `getDocument({ id })` and build the new schema string **from the document's current value**, so
   you only change the intended lines.
3. Batch all actions into a single `addActions` call, all with `scope: "global"`.
4. Vetra's codegen then rewrites `<name>.json`, `schema.graphql`, and `gen/` automatically.

### ⚠️ ALWAYS diff after regenerating

A document imported from an older `.phd` can be **behind** the working tree. Regenerating from it
overwrites the derived files and can silently revert unrelated parts of the model. After any
regeneration, run `git diff document-models/` and confirm **only** the intended lines changed, then
`bun run tsc` and `bun run test`.

Regeneration also picks up changes from the **stack**, not just from the model document. Real
example: after upgrading to 6.2.2-dev.45 and running `ph generate all`, the scalar block in
`knowledge-note/v1/schema.graphql` changed `scalar Attachment` → `scalar AttachmentRef` and the
generator moved the `KnowledgeNoteLocalState` / `PersonalTag` block from the bottom of the file to
the top. Neither edit came from the model JSON (`AttachmentRef` does not appear in it) — both came
from the current codegen's scalar registry and emit order. A `git diff` that looks alarming can
therefore be legitimate codegen output; confirm the source before assuming someone hand-edited.

## ⚠️ Versioning a document model (breaking state changes)

**A state change that existing documents cannot satisfy — a new non-nullable
field, a narrowed enum — MUST go in a new specification version.** Changing the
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

### Order of operations — it is forced

`RELEASE_NEW_VERSION` copies the **latest** specification, and every other
meta-model reducer edits the **latest** specification. So if the new schema is
already in place under v1, it has to be reverted first, or v1 and v2 end up
identical and codegen emits a no-op upgrade reducer.

1. **Revert the spec to the last published shape** via MCP (`SET_STATE_SCHEMA`,
   `SET_INITIAL_STATE`, `DELETE_OPERATION`, `SET_OPERATION_REDUCER`,
   `DELETE_OPERATION_ERROR`). Diff it against the published tarball or git tag
   and assert byte-equality before continuing.
2. **`RELEASE_NEW_VERSION`** with empty input `{}` — v1 is now frozen history.
3. **Re-apply the new schema and operations onto v2** (now the latest spec).
4. **Regenerate** — Vetra's watcher does this on the document change, or
   `ph generate document-model --dir document-models/<name>`.
5. **Two manual fixups.** Codegen's carry-forward pass has an off-by-one
   (`if (previousVersion <= 1) return`), so for v1→v2 only files it generates
   itself reach `v2/`. Hand-written tests stay behind in `v1/tests/` and must be
   moved with their import paths rewritten `source/v1` → `source/v2`. Restore
   `v1/src/reducers/*.ts` from the published tag so v1 compiles against v1 types.
6. `git diff document-models/`, then `bun run tsc`, `test`, `build`.

Codegen writes `upgrades/v<N>.ts` **once and never overwrites it**, so hand
edits survive. An added field is filled from the new spec's `initialValue`, else
the schema zero value (`[T!]!` → `[]`); a *changed* field type yields a reducer
that throws until you write the migration yourself. The generated reducer
migrates **both `state` and `initialState`**, and existing data always wins.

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
