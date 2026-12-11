// @ts-check
/**
 * Gives a local vault its pipeline at start: the Knowledge Vault connection and
 * the "Vault pipeline (auto)" workflow, from the template the desktop app uses.
 * The work is in scripts/lib/seed-vault-pipeline.mjs; this only runs it.
 *
 * Listed in hosts/vetra/host.js alone, not in the switchboard host: the desktop
 * host inherits that host's plugins and builds the pipeline itself, and a
 * deployed Switchboard signs in with real tokens. Off with
 * KNOWLEDGE_VAULT_SEED_PIPELINE=0.
 */
import { join } from "node:path";
import { seedVaultPipeline } from "../../../scripts/lib/seed-vault-pipeline.mjs";

/**
 * The context fields this plugin reads.
 * @typedef {object} PortContext
 * @property {number} serverPort
 * @typedef {object} LoggerContext
 * @property {{ info: (message: string) => void, warn: (message: string) => void }} logger
 */

/** @type {number | undefined} */
let port;

/** @type {import("@powerhousedao/host-core").HostPlugin<{ onHttpMounting: (ctx: PortContext) => Promise<void>, onDrivesReady: (ctx: LoggerContext) => Promise<void> }>} */
export default {
  name: "knowledge-vault-pipeline",
  appliesTo: "switchboard",
  hooks: {
    onHttpMounting: async (ctx) => {
      port = ctx.serverPort;
    },
    // Not awaited: the vault drive is created after this hook under `ph run`, and a
    // start must never wait on it, let alone fail because of it.
    onDrivesReady: async (ctx) => {
      if (port === undefined) return;
      const origin = `http://localhost:${port}`;
      void seedVaultPipeline({
        graphqlUrl: `http://127.0.0.1:${port}/graphql`,
        origin,
        markerPath: join(process.cwd(), ".ph", "knowledge-vault-pipeline.json"),
        log: (line) => ctx.logger.info(line),
      }).catch((error) => {
        ctx.logger.warn(`[vault-pipeline] could not create the pipeline: ${error instanceof Error ? error.message : String(error)}`);
      });
    },
  },
};
