/**
 * Version 1 of the Derivation model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { derivationModel } from "./definition.js";
import { derivationDerivationManagement } from "./modules/derivation-management.js";

export const derivationV1 = derivationModel.version({
  modules: [derivationDerivationManagement],
});
