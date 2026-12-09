/**
 * The Tension document model. Each version is a named export, and
 * `Tension` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { tensionUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { tensionV1 } from "./v1/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [tensionV1],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const TensionV1 = family.at(1);

export const Tension = TensionV1;

export const tensionUpgradeManifest = family.upgradeManifest;
