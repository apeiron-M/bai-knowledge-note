/**
 * Version 1 of the Observation model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { observationModel } from "./definition.js";
import { observationObservationManagement } from "./modules/observation-management.js";

export const observationV1 = observationModel.version({
  modules: [observationObservationManagement],
});
