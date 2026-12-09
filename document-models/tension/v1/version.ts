/**
 * Version 1 of the Tension model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { tensionModel } from "./definition.js";
import { tensionTensionManagement } from "./modules/tension-management.js";

export const tensionV1 = tensionModel.version({
  modules: [tensionTensionManagement],
});
