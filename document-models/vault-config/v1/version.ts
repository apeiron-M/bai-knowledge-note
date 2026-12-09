/**
 * Version 1 of the VaultConfig model. To add version 2, copy this
 * directory to `v2`, set `version: 2` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { vaultConfigModel } from "./definition.js";
import { vaultConfigConfigManagement } from "./modules/config-management.js";

export const vaultConfigV1 = vaultConfigModel.version({
  modules: [vaultConfigConfigManagement],
});
