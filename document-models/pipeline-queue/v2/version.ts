/**
 * Version 2 of the PipelineQueue model. To add version 3, copy this
 * directory to `v3`, set `version: 3` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { pipelineQueueModel } from "./definition.js";
import { pipelineQueueQueueManagement } from "./modules/queue-management.js";

export const pipelineQueueV2 = pipelineQueueModel.version({
  modules: [pipelineQueueQueueManagement],
});
