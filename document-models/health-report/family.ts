/**
 * The HealthReport document model. Each version is a named export, and
 * `HealthReport` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { healthReportUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { healthReportV1 } from "./v1/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [healthReportV1],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const HealthReportV1 = family.at(1);

export const HealthReport = HealthReportV1;

export const healthReportUpgradeManifest = family.upgradeManifest;
