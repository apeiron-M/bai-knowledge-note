/**
 * The Source document model. Each version is a named export, and
 * `Source` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { sourceUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { sourceV1 } from "./v1/version.js";
import { sourceV2 } from "./v2/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [sourceV1, sourceV2],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const SourceV1 = family.at(1);

export const SourceV2 = family.at(2);

export const Source = SourceV2;

export const sourceUpgradeManifest = family.upgradeManifest;
