/**
 * Version 1 of the ResearchClaim model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { researchClaimModel } from "./definition.js";
import { researchClaimClaimManagement } from "./modules/claim-management.js";

export const researchClaimV1 = researchClaimModel.version({
  modules: [researchClaimClaimManagement],
});
