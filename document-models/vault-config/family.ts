/**
 * The VaultConfig document model. Each version is a named export, and
 * `VaultConfig` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { vaultConfigUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { vaultConfigV1 } from "./v1/version.js";
import { vaultConfigV2 } from "./v2/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [vaultConfigV1, vaultConfigV2],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const VaultConfigV1 = family.at(1);

export const VaultConfigV2 = family.at(2);

export const VaultConfig = VaultConfigV2;

export const vaultConfigUpgradeManifest = family.upgradeManifest;
