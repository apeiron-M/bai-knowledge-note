/**
 * Version 1 of the Moc model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { mocModel } from "./definition.js";
import { mocMocManagement } from "./modules/moc-management.js";

export const mocV1 = mocModel.version({
  modules: [mocMocManagement],
});
