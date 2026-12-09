/**
 * Version 1 of the ScopeOfWork model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { scopeOfWorkModel } from "./definition.js";
import { scopeOfWorkScopeOfWork } from "./modules/scope-of-work.js";
import { scopeOfWorkDeliverables } from "./modules/deliverables.js";
import { scopeOfWorkRoadmaps } from "./modules/roadmaps.js";
import { scopeOfWorkMilestones } from "./modules/milestones.js";
import { scopeOfWorkDeliverablesSet } from "./modules/deliverables-set.js";
import { scopeOfWorkContributors } from "./modules/contributors.js";
import { scopeOfWorkProjects } from "./modules/projects.js";

export const scopeOfWorkV1 = scopeOfWorkModel.version({
  modules: [
    scopeOfWorkScopeOfWork,
    scopeOfWorkDeliverables,
    scopeOfWorkRoadmaps,
    scopeOfWorkMilestones,
    scopeOfWorkDeliverablesSet,
    scopeOfWorkContributors,
    scopeOfWorkProjects,
  ],
});
