/**
 * The Observation document model. Each version is a named export, and
 * `Observation` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { observationUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { observationV1 } from "./v1/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [observationV1],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const ObservationV1 = family.at(1);

export const Observation = ObservationV1;

export const observationUpgradeManifest = family.upgradeManifest;
