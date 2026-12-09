/**
 * Version 1 of the Source model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { sourceModel } from "./definition.js";
import { sourceSourceManagement } from "./modules/source-management.js";

export const sourceV1 = sourceModel.version({
  modules: [sourceSourceManagement],
});
