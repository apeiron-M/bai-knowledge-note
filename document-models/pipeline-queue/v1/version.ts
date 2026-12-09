/**
 * Version 1 of the PipelineQueue model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { pipelineQueueModel } from "./definition.js";
import { pipelineQueueQueueManagement } from "./modules/queue-management.js";

export const pipelineQueueV1 = pipelineQueueModel.version({
  modules: [pipelineQueueQueueManagement],
});
