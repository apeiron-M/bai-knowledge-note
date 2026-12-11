#!/usr/bin/env node
// Give a running local vault its pipeline by hand: what `bun run vetra` does at start
// (hosts/vetra/plugins/vault-pipeline.js). Reads the same variables from .env.
//
//   node scripts/seed-vault-pipeline.mjs [--url http://localhost:4001] [--force]
//
// --force creates it again after you deleted it (the start-up plugin never does).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { seedVaultPipeline } from "./lib/seed-vault-pipeline.mjs";

const i = process.argv.indexOf("--url");
const origin = (i > 0 && process.argv[i + 1] ? process.argv[i + 1] : "http://localhost:4001").replace(/\/+$/, "");

// The Switchboard read .env when it started; read the same file, without overriding the shell.
const env = { ...process.env };
const file = join(process.cwd(), ".env");
if (existsSync(file)) {
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && env[m[1]] === undefined) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
}

const result = await seedVaultPipeline({
  graphqlUrl: `${origin}/graphql`,
  origin,
  markerPath: join(process.cwd(), ".ph", "knowledge-vault-pipeline.json"),
  env,
  waitMs: 10_000,
  force: process.argv.includes("--force"),
});
console.log(JSON.stringify(result));
