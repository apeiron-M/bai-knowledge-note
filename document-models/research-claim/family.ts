/**
 * The ResearchClaim document model. Each version is a named export, and
 * `ResearchClaim` is the latest one.
 */
import { defineDocumentModelFamily, materialize } from "document-model";
import { researchClaimUpgradeManifest as declaredUpgradeManifest } from "./upgrades/index.js";
import { researchClaimV1 } from "./v1/version.js";

const family = materialize(
  defineDocumentModelFamily({
    versions: [researchClaimV1],
    upgradeManifest: declaredUpgradeManifest,
  }),
);

export const ResearchClaimV1 = family.at(1);

export const ResearchClaim = ResearchClaimV1;

export const researchClaimUpgradeManifest = family.upgradeManifest;
