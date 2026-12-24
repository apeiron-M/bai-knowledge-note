![Knowledge Vault — turns what you read into ideas you can find.](.github/assets/header.png)

# Knowledge Vault

**A shared memory for your team.** Everything you read — articles, meeting notes, transcripts, docs — goes in. The vault breaks it into small, clear ideas, connects each idea to the ones it relates to, and lets you ask questions in plain language. Every answer comes from your own notes, with the sources cited.

Knowledge Vault is an app for [Powerhouse Connect](https://powerhouse.inc/), built as a Powerhouse package. This repository is that package.

## What it does

- **Turns documents into ideas.** Each note holds one idea, written as a clear sentence. When two sources say the same thing, they add to the same note instead of repeating it in two places.
- **Connects ideas.** Notes are linked to each other, and every link says *why* the two belong together. Topic maps group related notes, so you can browse an area the way you'd browse a table of contents.
- **Answers questions with sources.** Ask the chat anything. It searches the vault, reads the notes that match, and writes an answer with a numbered citation for every note it used — so you can check each claim.
- **Keeps a human in charge.** AI agents can do the heavy lifting — reading sources, writing notes, making links — but a person approves what becomes part of the vault. An author can't approve their own note.
- **Remembers who did what.** Every change is signed and kept, so you can always see who changed a note, when, and what it said before.



## A quick tour

When you open a vault you land on **Chat**. The other views sit alongside it:


| View                                               | What you do there                                                                  |
| -------------------------------------------------- | ---------------------------------------------------------------------------------- |
| **Chat**                                           | Ask a question, get an answer with citations                                       |
| **Search**                                         | Find notes by meaning, not just by exact words                                     |
| **Notes**                                          | Browse every note with its status and topics                                       |
| **Graph**                                          | See how all the ideas connect                                                      |
| **Sources**                                        | The original material the notes came from                                          |
| **Projects** / **Scope**                           | Plans and deliverables, linked to the knowledge behind them                        |
| **Activity**, **Health**, **Pipeline**, **Access** | Who changed what, how healthy the vault is, what's being processed, who can see it |




## How knowledge gets in

1. **Add a source** — paste an article, upload a transcript, or import a document.
2. **Queue it for processing** — one click.
3. **An agent extracts the ideas** — each one becomes its own note, linked to the source it came from.
4. **The ideas get connected** — to each other and into topic maps.
5. **A person reviews and approves** — approved notes become part of the vault.
6. **Health checks run** — the vault reports anything that needs attention.

You can do all of this by hand in the app. The agent side runs through the [powerhouse-knowledge](https://github.com/liberuum/powerhouse-knowledge) plugin for Claude Code, which knows how to seed sources, extract notes, link them and verify the result.

## Choose where the AI runs

The chat reads your vault with a set of read-only tools. You pick the model; the setting stays in your browser:

- **OpenRouter** — hosted models, including free ones. Sign in or paste a key.
- **Your own server** — Ollama, LM Studio, vLLM, llama.cpp, or any OpenAI-compatible endpoint.
- **Connect's AI settings** — reuse the assistant you've already set up in Connect.

The chat can only read. It has no way to run code or change your vault.

## Run it yourself

### How Powerhouse fits together (if you're new here)

Knowledge Vault is built on [Powerhouse](https://powerhouse.inc/). Four concepts explain the whole repo:

- **Document models (`document-models/`)** — typed, event-sourced data schemas (notes, MoCs, sources, tensions, etc.). Every edit is a signed operation replayed through pure reducers.
- **Drives** — folders of documents that sync as a unit. A Knowledge Vault is a drive whose `preferredEditor` is `knowledge-vault`.
- **Switchboard** — the backend server (`http://localhost:4001`). It runs the reactor (storage + operation replay), **processors** (the graph indexer + semantic embeddings), **subgraphs** (GraphQL + REST APIs), and **workflows**.
- **Connect** — the browser app (`http://localhost:3001` in Vetra Studio, `:3000` standalone) that renders drive apps and document editors. **Vetra** (`bun run vetra`) runs Switchboard and Connect together for local development.

### Develop locally

You need [Bun](https://bun.sh). Adding files as sources also needs [Node.js](https://nodejs.org) 24 or newer, which runs the file converter. Turning sources into notes needs an API key for an LLM (see *The vault pipeline* below). No global `ph` CLI or registry install is needed. `bun.lock` is the only lockfile, so don't use `npm` or `pnpm`.

```bash
git clone https://github.com/apeiron-M/bai-knowledge-note.git
cd bai-knowledge-note
bun install
cp .env.example .env   # local settings, read by the Switchboard when it starts
bun run vetra
```

- **Connect:** `http://localhost:3001` | **Switchboard:** `http://localhost:4001/graphql` (REST: `/api/@powerhousedao/knowledge-note`)
- **Preconfigured drives:** **Knowledge Vault** (`knowledge-vault`), **Vetra Preview** (`vetra-preview`), and **Vault workflows** (`workflows`, with its icon) are created and attached to Connect automatically. Opening a fresh vault drive initializes its folders and singletons automatically.
- **Hot reload:** Edits in `document-models/`, `editors/`, `processors/`, and `subgraphs/` reload from source (no build needed; only `subgraphs/convert` routes require a restart).
- **Harmless startup noise:** `Failed to load source map for …/node_modules/@powerhousedao/devtools/dist/mount.js` (and `input-group-…js`, `es-…js`, `schema-diagram-…js`) in the `bun run vetra` output is not an error in the vault. The Powerhouse devtools package points to source maps that it leaves out of its published files; Vite warns once per file, and everything still works.
- **Your `.env`:** the Switchboard reads it only when it starts, so restart `bun run vetra` after any change. Settings added to [.env.example](.env.example) later do not reach a `.env` you copied earlier: after pulling, compare the two (`diff .env.example .env`). `bun run converter` also names any setting your `.env` lacks.
- **Use the vault without signing in:** `.env.example` sets `KNOWLEDGE_VAULT_OPEN_MODE=1`. With sign-in off, the vault's REST routes and file conversion still refuse anyone who is not signed in, unless the Switchboard declares itself open; without this line, "Add sources", Paste text and the REST API answer 401. Keep in mind that a Switchboard with sign-in off is open to anyone who can reach port 4001, and it listens on every network interface, not only on your own computer; open mode adds the REST routes and file conversion to what they can use. On a shared network, block the port or turn sign-in on (next item).
- **Test with Renown sign-in:** in `.env`, uncomment `AUTH_ENABLED`, `ADMINS` (your Renown ETH address), `DOCUMENT_PERMISSIONS_ENABLED` and `DEFAULT_PROTECTION`, then restart `bun run vetra`. `KNOWLEDGE_VAULT_OPEN_MODE` is ignored once `AUTH_ENABLED=true`.
- **The vault pipeline:** on first start, `bun run vetra` creates the **Vault pipeline (auto)** workflow and its **Knowledge Vault** connection in the **Vault workflows** drive, from [the same template](pieces/knowledge-vault/templates/pipeline.json) the desktop app uses. Every source queued for extraction then goes through extract → connect → place in MoCs → verify → vault health. The one thing it needs from you is a key for an OpenAI-compatible LLM API, OpenRouter by default (<https://openrouter.ai/keys>; give the key a spending limit). In Workflow Studio, open the **Knowledge Vault** connection in the **Vault workflows** drive, paste the key into **LLM API key**, **Save**, and test the connection: it says whether the provider accepts the key and what its limit is. The key is stored encrypted and needs no restart. The workflow is on from the start; until the connection has a key, every source fails at its first model call, at most three times. For sources queued before the key, switch the workflow off and on.
  - It is created only with sign-in off and `KNOWLEDGE_VAULT_OPEN_MODE=1`, where the connection needs no Renown token. With sign-in on, build the connection in Workflow Studio with a token from `bunx ph-cli login` followed by `bunx ph-cli access-token --expiry 90d`.
  - The workflow runtime calls the vault on `localhost`, which `PH_WORKFLOWS_EGRESS_ALLOW_ADDRESSES=127.0.0.1/32,::1/128` in `.env` allows.
  - A pipeline you delete is not created again; `node scripts/seed-vault-pipeline.mjs --force` brings it back. `KNOWLEDGE_VAULT_SEED_PIPELINE=0` turns the whole thing off.
- **Workflow updates on a shared Switchboard:** a workflow step names its piece's exact version, so a new release does not reach the vault's workflows until each one is moved and published, and a run acts as whoever published it. Set `KNOWLEDGE_VAULT_PUBLISHER_KEY` and the Switchboard does this each time it starts, signed by a Renown account kept for workflows instead of a person's wallet.
  - The value is that account's `.ph/.keypair.json` and `.ph/.renown.json` merged: `jq -c -s '.[0] + .[1]' .ph/.keypair.json .ph/.renown.json`. It has the format of Grant Management's `GRANTS_PUBLISHER_KEY`, and can be the same value. It is not the wallet's private key. The account needs write access to the Workflows drive.
  - It updates every published workflow that uses the Knowledge Vault piece, and publishes again one that someone else published. It creates nothing and switches nothing on or off. It leaves a workflow with unpublished edits alone and says so in the log (`[vault-workflows]`). A workflow paused after a failed run starts again when it moves to a new version.
  - By hand: `node scripts/update-vault-workflows.mjs --url https://<switchboard> --key <file> --dry-run`, then without `--dry-run`.
- **Add files as sources (PDF, DOCX, HTML, …):** the vault converts files through a separate service that `bun run vetra` does not start. Run it in a second terminal:

  ```bash
  bun run converter:models   # once, about 700 MB: needed for PDFs and images
  bun run converter          # needs Node 24+; the first run fetches the service into your cache folder
  ```

  Without the models it converts Markdown, HTML, DOCX, CSV and EPUB. It is opt-in because it holds about 1.4 GB of memory once it has read a PDF. The vault finds it through `CONVERT_SERVICE_URL=http://127.0.0.1:5011`, which `.env.example` sets. When the Sources view says the vault can't take files, it also says why: you are not signed in (see `KNOWLEDGE_VAULT_OPEN_MODE` above), `CONVERT_SERVICE_URL` is not set, or the converter is not answering.

Before committing:

```bash
bunx ph-cli model check   # validate document models
bun run tsc               # type check (app + hosts)
bun run lint:fix          # lint
bun run test:coverage     # tests (95%+ reducer coverage)
```

> Full contributor rules (replicating mode `?reactorClient=in-process`, browser vault isolation, model versioning): [CLAUDE.md](CLAUDE.md).

### Add it to another Powerhouse project

If you're **not** cloning this repo and instead want to add Knowledge Vault as a package to a separate Powerhouse project (created with `ph init`), install the Powerhouse CLI and pull `@powerhousedao/knowledge-note` from [registry.vetra.io](https://registry.vetra.io):

```bash
bun install -g ph-cmd @powerhousedao/ph-cli
ph install @powerhousedao/knowledge-note --registry https://registry.vetra.io
```

This registers the package in that project's `powerhouse.config.json`, and Connect loads it from the registry at runtime. Add `--local` to also install it into `node_modules` and bundle it into your Connect build.

### Deploy to production

The [Dockerfile](Dockerfile) and [docker/](docker/) build two images (`switchboard` and `connect`). The Switchboard container copies [hosts/switchboard/host.js](hosts/switchboard/host.js) and starts via `ph run switchboard`, so on first boot it automatically seeds the **Knowledge Vault** (`knowledge-vault`, `preferredEditor: "knowledge-vault"`) and **Vault workflows** (`workflows`, with its icon) drives without manual creation.

Set these environment variables on Switchboard (see [powerhouse.manifest.json](powerhouse.manifest.json) for the full list):

| Variable | What it does |
| --- | --- |
| `DATABASE_URL` & `PH_REACTOR_DATABASE_URL` | Postgres URLs for the read-model store and reactor document store (without `PH_REACTOR_DATABASE_URL`, documents live in container-local PGlite) |
| `PUBLIC_URL` & `PH_SWITCHBOARD_PUBLIC_URL` | Public HTTPS origin for webhook URLs and attachment downloads. A Knowledge Vault connection without a Switchboard URL uses `PUBLIC_URL`, so workflows follow a new domain |
| `PH_WORKFLOWS_SECRETS_MASTER_KEY` | 64-hex-char key used to encrypt workflow connection secrets |
| `AUTH_ENABLED` | Sign people in with Renown and check who they are (`true`) |
| `ADMINS` | Comma-separated admin addresses that have full access to all drives (list at least two) |
| `DOCUMENT_PERMISSIONS_ENABLED` | Turn on per-document read / write / admin access (`true`) |
| `DEFAULT_PROTECTION` | New documents and drives are private until someone is granted access (`true`) |
| `REQUIRE_AUTHENTICATED_CALLER` | Refuse anonymous requests with `401` (`true`) |

To have the drives appear automatically in Connect as soon as a user signs in with Renown, configure `connect.drives.defaultDrives` (via `PH_CONNECT_CONFIG_JSON` on the official Connect image, or `ph connect build --default-drives-url`):

```json
{
  "connect": {
    "drives": {
      "defaultDrives": [
        { "url": "https://switchboard.your-domain.com/d/knowledge-vault", "name": "Knowledge Vault" },
        { "url": "https://switchboard.your-domain.com/d/workflows", "name": "Vault workflows" }
      ],
      "preserveStrategy": "preserve-by-url-and-detach"
    }
  }
}
```

With auth enabled:
- **Admins** (`ADMINS`) see and open the **Knowledge Vault** drive immediately after signing in with Renown; opening it the first time auto-initializes its folders and singletons.
- **Other users** see the drive once an admin grants them access in the vault's **Access** tab — no manual drive URL setup needed.

## What's in this repository

| Folder | What's inside |
| --- | --- |
| [document-models/](document-models/) | The data: notes, topic maps, sources, tensions, health reports and more — each with its schema, reducers and upgrades |
| [editors/](editors/) | The user interface — the Knowledge Vault drive app and an editor for each document type |
| [processors/](processors/) | The graph indexer, which keeps a searchable copy of the vault up to date (including meaning-based search) |
| [subgraphs/](subgraphs/) | The APIs: the GraphQL knowledge-graph API, the REST API for agents, and the Docling convert service |
| [hosts/](hosts/) | Declarative host configs (`switchboard`, `connect`, `vetra`, `cli`, `desktop`) and default drives |
| [pieces/](pieces/) | Workflow pieces (`@powerhousedao/piece-knowledge-vault`) for automating source ingestion and pipelines |
| [browser/](browser/) | Self-contained in-page vault for the landing site's "Try on web" demo (isolated from the server build) |
| [scripts/](scripts/) | Build, migration and maintenance tools |
| [tests/](tests/) | Unit, processor and integration tests |




## Learn more

- **[powerhouse-knowledge](https://github.com/liberuum/powerhouse-knowledge)** — the Claude Code plugin agents use to work with a vault.

Knowledge Vault is a Powerhouse port of **Ars Contexta**, a personal knowledge method built on markdown files and wiki links, rebuilt here as shared, signed documents that a whole team can work in.

## License

[AGPL-3.0-only](LICENSE)