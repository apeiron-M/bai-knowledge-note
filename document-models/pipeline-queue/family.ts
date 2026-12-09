/**
 * The PipelineQueue document model. Each version is a named export, and
 * `PipelineQueue` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { pipelineQueueUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { pipelineQueueV1 } from "./v1/version.js";
import { pipelineQueueV2 } from "./v2/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [pipelineQueueV1, pipelineQueueV2],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const PipelineQueueV1 = family.at(1);

export const PipelineQueueV2 = family.at(2);

export const PipelineQueue = PipelineQueueV2;

export const pipelineQueueUpgradeManifest = family.upgradeManifest;
