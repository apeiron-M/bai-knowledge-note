/**
 * Version 2 of the KnowledgeNote model. To add version 3, copy this
 * directory to `v3`, set `version: 3` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { knowledgeNoteModel } from "./definition.js";
import { knowledgeNoteContent } from "./modules/content.js";
import { knowledgeNoteProvenance } from "./modules/provenance.js";
import { knowledgeNoteLinking } from "./modules/linking.js";
import { knowledgeNoteLifecycle } from "./modules/lifecycle.js";
import { knowledgeNoteLocal } from "./modules/local.js";

export const knowledgeNoteV2 = knowledgeNoteModel.version({
  modules: [
    knowledgeNoteContent,
    knowledgeNoteProvenance,
    knowledgeNoteLinking,
    knowledgeNoteLifecycle,
    knowledgeNoteLocal,
  ],
});
