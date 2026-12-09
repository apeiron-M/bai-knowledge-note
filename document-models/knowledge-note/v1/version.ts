/**
 * Version 1 of the KnowledgeNote model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { knowledgeNoteModel } from "./definition.js";
import { knowledgeNoteContent } from "./modules/content.js";
import { knowledgeNoteProvenance } from "./modules/provenance.js";
import { knowledgeNoteLinking } from "./modules/linking.js";
import { knowledgeNoteLifecycle } from "./modules/lifecycle.js";
import { knowledgeNoteLocal } from "./modules/local.js";

export const knowledgeNoteV1 = knowledgeNoteModel.version({
  modules: [
    knowledgeNoteContent,
    knowledgeNoteProvenance,
    knowledgeNoteLinking,
    knowledgeNoteLifecycle,
    knowledgeNoteLocal,
  ],
});
