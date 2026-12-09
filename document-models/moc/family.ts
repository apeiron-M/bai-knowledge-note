/**
 * The Moc document model. Each version is a named export, and
 * `Moc` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { mocUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { mocV1 } from "./v1/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [mocV1],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const MocV1 = family.at(1);

export const Moc = MocV1;

export const mocUpgradeManifest = family.upgradeManifest;
