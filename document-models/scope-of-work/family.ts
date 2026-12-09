/**
 * The ScopeOfWork document model. Each version is a named export, and
 * `ScopeOfWork` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { scopeOfWorkUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { scopeOfWorkV1 } from "./v1/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [scopeOfWorkV1],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const ScopeOfWorkV1 = family.at(1);

export const ScopeOfWork = ScopeOfWorkV1;

export const scopeOfWorkUpgradeManifest = family.upgradeManifest;
