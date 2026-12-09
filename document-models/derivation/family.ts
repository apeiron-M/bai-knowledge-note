/**
 * The Derivation document model. Each version is a named export, and
 * `Derivation` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { derivationUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { derivationV1 } from "./v1/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [derivationV1],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const DerivationV1 = family.at(1);

export const Derivation = DerivationV1;

export const derivationUpgradeManifest = family.upgradeManifest;
