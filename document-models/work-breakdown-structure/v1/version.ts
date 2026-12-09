/**
 * Version 1 of the Work Breakdown Structure model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { workBreakdownStructureModel } from "./definition.js";
import { workBreakdownStructureGoals } from "./modules/goals.js";
import { workBreakdownStructureWorkflow } from "./modules/workflow.js";
import { workBreakdownStructureDocumentation } from "./modules/documentation.js";

export const workBreakdownStructureV1 = workBreakdownStructureModel.version({
  modules: [
    workBreakdownStructureGoals,
    workBreakdownStructureWorkflow,
    workBreakdownStructureDocumentation,
  ],
});
