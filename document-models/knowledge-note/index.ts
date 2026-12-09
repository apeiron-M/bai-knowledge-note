/**
 * The KnowledgeNote document model. Each version is a named export, and
 * KnowledgeNote is the latest one. The names the latest version's generated
 * code exported come from ./v2/index.ts. Written by ph migrate.
 */
export {
  KnowledgeNote,
  knowledgeNoteUpgradeManifest,
  KnowledgeNoteV1,
  KnowledgeNoteV2,
} from "./family.js";
export { v2 } from "./upgrades/v2.js";
export * from "./v2/index.js";
