#!/usr/bin/env node
/**
 * Run the file conversion service for local development.
 *
 *   bun run converter          start it on http://127.0.0.1:5011
 *   bun run converter:models   fetch the PDF and image models (~700 MB, once)
 *
 * The vault does not ship the converter (subgraphs/convert/lib/probe.ts says
 * why): it reaches one by URL, `CONVERT_SERVICE_URL`. In production that is a
 * container beside the Switchboard. On a developer's machine nothing provides
 * it, and "Add sources" cannot take a file. This script is that provider.
 *
 * It keeps a checkout of the service (github.com/liberuum/docling) at a pinned
 * commit, installs its dependencies there, and runs its server under Node.
 * Nothing is added to this package's dependencies, and `bun run vetra` does
 * not start it: once it has read a PDF the service holds about 1.4 GB.
 *
 * The checkout and the models live in the user's cache folder
 * (`~/.cache/knowledge-vault-converter` on Linux), not in the project. Inside
 * the project, Vite watched the checkout: its `tsconfig.json` appearing made a
 * running `bun run vetra` clear its cache and reload every page. Outside it,
 * every clone on the machine also shares one 700 MB set of models.
 *
 * Without the models the service converts Markdown, HTML, DOCX, CSV and EPUB.
 * PDFs and images need `converter:models`. (The service's own hint names
 * `npm run fetch-models`; here that is `bun run converter:models`.)
 *
 * Environment:
 *   CONVERT_SERVICE_DIR  use this checkout of the service, not the pinned one
 *   CONVERT_SERVICE_URL  the port is read from it (default 5011)
 *   CONVERT_HOME         where the checkout and the models are kept
 *   DOCLING_RS_HOME      where the models live (default <CONVERT_HOME>/models)
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SERVICE_REPO = "https://github.com/liberuum/docling.git";
/** The service commit this vault is run against. Move it on purpose, with a test. */
const SERVICE_COMMIT = "197ebdcce92cfc24b08fa8f9acc5565edf924fff";
const DEFAULT_PORT = 5011;
/** The service runs TypeScript with Node's own type stripping. */
const MIN_NODE_MAJOR = 24;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** The user's cache folder for this tool: outside the project, so no dev server watches it. */
function cacheHome() {
  if (process.env.CONVERT_HOME) return resolve(process.env.CONVERT_HOME);
  const name = "knowledge-vault-converter";
  if (process.platform === "darwin") return join(homedir(), "Library", "Caches", name);
  if (process.platform === "win32") {
    return join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), name);
  }
  return join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), name);
}
const home = cacheHome();
const command = process.argv[2] ?? "start";

function fail(message) {
  console.error(`[converter] ${message}`);
  process.exit(1);
}

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, stdio: "inherit" });
  if (result.error) fail(`could not run ${cmd}: ${result.error.message}`);
  if (result.status !== 0) fail(`${cmd} ${args.join(" ")} exited with ${result.status}`);
}

/** The port named in CONVERT_SERVICE_URL (the shell's, or .env's), so the vault and the service agree. */
function port() {
  let url = process.env.CONVERT_SERVICE_URL;
  if (!url && existsSync(join(root, ".env"))) {
    const line = readFileSync(join(root, ".env"), "utf8")
      .split("\n")
      .find((l) => /^\s*CONVERT_SERVICE_URL\s*=/.test(l));
    url = line?.split("=").slice(1).join("=").trim().replace(/^["']|["']$/g, "");
  }
  if (!url) return DEFAULT_PORT;
  try {
    return Number(new URL(url).port) || DEFAULT_PORT;
  } catch {
    return DEFAULT_PORT;
  }
}

/** The keys a dotenv file sets (comments and blank lines skipped); null when there is no file. */
function envKeys(file) {
  if (!existsSync(file)) return null;
  const keys = readFileSync(file, "utf8")
    .split("\n")
    .map((line) => /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1])
    .filter(Boolean);
  return new Set(keys);
}

/**
 * Say what the vault's `.env` lacks, here, where the developer is looking.
 *
 * Copying `.env.example` is a one-off: a setting added to it later never
 * reaches a `.env` copied before. Without `KNOWLEDGE_VAULT_OPEN_MODE`, "Add
 * sources" reported that the vault could not read files while this service
 * was running and `CONVERT_SERVICE_URL` was set.
 */
function checkEnv() {
  const have = envKeys(join(root, ".env"));
  if (have === null) {
    console.warn(
      "[converter] there is no .env: copy .env.example to .env and restart `bun run vetra`, or the vault will not use this service",
    );
    return;
  }
  const missing = [...(envKeys(join(root, ".env.example")) ?? [])].filter((key) => !have.has(key));
  if (missing.length > 0) {
    console.warn(
      `[converter] .env lacks ${missing.join(", ")}, which .env.example sets: copy ${missing.length === 1 ? "that line" : "those lines"} over and restart \`bun run vetra\``,
    );
  }
}

/** A checkout of the service with its dependencies installed. */
function serviceDir() {
  const own = process.env.CONVERT_SERVICE_DIR;
  if (own) {
    const dir = resolve(own);
    if (!existsSync(join(dir, "src", "server.ts"))) {
      fail(`CONVERT_SERVICE_DIR=${own} has no src/server.ts`);
    }
    if (!existsSync(join(dir, "node_modules"))) run("bun", ["install"], dir);
    return dir;
  }
  const dir = join(home, "service");
  const stamp = join(home, "service.commit");
  const have = existsSync(stamp) ? readFileSync(stamp, "utf8").trim() : null;
  if (have !== SERVICE_COMMIT || !existsSync(join(dir, "src", "server.ts"))) {
    console.log(`[converter] fetching the service at ${SERVICE_COMMIT.slice(0, 7)} into ${dir}`);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    run("git", ["init", "--quiet"], dir);
    run("git", ["fetch", "--quiet", "--depth", "1", SERVICE_REPO, SERVICE_COMMIT], dir);
    run("git", ["checkout", "--quiet", "FETCH_HEAD"], dir);
    run("bun", ["install", "--frozen-lockfile"], dir);
    writeFileSync(stamp, `${SERVICE_COMMIT}\n`);
  }
  return dir;
}

const major = Number(process.versions.node.split(".")[0]);
if (major < MIN_NODE_MAJOR) {
  fail(`the conversion service needs Node ${MIN_NODE_MAJOR} or newer; this is ${process.versions.node}`);
}
if (command !== "start" && command !== "models") {
  fail(`unknown command "${command}": use "start" or "models"`);
}

const dir = serviceDir();
const models = resolve(process.env.DOCLING_RS_HOME ?? join(home, "models"));
mkdirSync(models, { recursive: true });
const env = { ...process.env, DOCLING_RS_HOME: models, CONVERT_SERVICE_PORT: String(port()) };

if (command === "models") {
  console.log(`[converter] fetching the models into ${models} (about 700 MB)`);
  const result = spawnSync(process.execPath, ["src/fetch-models.mjs"], { cwd: dir, env, stdio: "inherit" });
  process.exit(result.status ?? 1);
}

console.log(
  `[converter] starting on http://127.0.0.1:${port()} (models: ${models})\n` +
    `[converter] the vault uses it when CONVERT_SERVICE_URL=http://127.0.0.1:${port()} is in .env`,
);
checkEnv();
if (readdirSync(models).length === 0) {
  console.warn(
    "[converter] no models yet: Markdown, HTML, DOCX, CSV and EPUB convert; PDFs and images need `bun run converter:models` (about 700 MB, once)",
  );
}
const child = spawn(process.execPath, ["src/server.ts"], { cwd: dir, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 0 : 1)));
