/**
 * Version 2 of the Source model. To add version 3, copy this
 * directory to `v3`, set `version: 3` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { sourceModel } from "./definition.js";
import { sourceSourceManagement } from "./modules/source-management.js";

export const sourceV2 = sourceModel.version({
  modules: [sourceSourceManagement],
});
