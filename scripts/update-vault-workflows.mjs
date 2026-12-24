#!/usr/bin/env node
// Bring a Switchboard's vault workflows onto the version it runs, signed by the
// workflow publisher: by hand what a Switchboard with KNOWLEDGE_VAULT_PUBLISHER_KEY
// does at start (subgraphs/http/workflow-updates.ts). Needs Node 24+.
//
//   node scripts/update-vault-workflows.mjs --url https://<switchboard> --key <publisher key file> [--dry-run]
//
// The key file holds the publisher's .ph/.keypair.json and .ph/.renown.json merged
// into one JSON object. Without --key it is read from KNOWLEDGE_VAULT_PUBLISHER_KEY.
import { readFileSync } from "node:fs";
import {
  KEY_NAME,
  client,
  publisherFrom,
  updateVaultWorkflows,
} from "../subgraphs/http/workflow-updates.ts";

const argOf = (name) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const url = argOf("--url")
  ?.replace(/\/+$/, "")
  .replace(/\/graphql$/, "");
const file = argOf("--key");
const text = file ? readFileSync(file, "utf8") : (process.env[KEY_NAME] ?? "");
if (!url || !text) {
  console.error(
    "Usage: node scripts/update-vault-workflows.mjs --url https://<switchboard> --key <publisher key file> [--dry-run]",
  );
  process.exit(1);
}
try {
  const publisher = publisherFrom(text);
  const result = await updateVaultWorkflows({
    gql: client(`${url}/graphql`, publisher.token),
    publisher,
    log: (line) => console.log(line),
    waitMs: 10_000,
    dryRun: process.argv.includes("--dry-run"),
  });
  if (result.failed.length > 0) process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
