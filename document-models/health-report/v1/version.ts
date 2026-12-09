/**
 * Version 1 of the HealthReport model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { healthReportModel } from "./definition.js";
import { healthReportReportManagement } from "./modules/report-management.js";

export const healthReportV1 = healthReportModel.version({
  modules: [healthReportReportManagement],
});
