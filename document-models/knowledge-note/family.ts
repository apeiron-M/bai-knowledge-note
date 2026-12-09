/**
 * The KnowledgeNote document model. Each version is a named export, and
 * `KnowledgeNote` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { knowledgeNoteUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { knowledgeNoteV1 } from "./v1/version.js";
import { knowledgeNoteV2 } from "./v2/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [knowledgeNoteV1, knowledgeNoteV2],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const KnowledgeNoteV1 = family.at(1);

export const KnowledgeNoteV2 = family.at(2);

export const KnowledgeNote = KnowledgeNoteV2;

export const knowledgeNoteUpgradeManifest = family.upgradeManifest;
