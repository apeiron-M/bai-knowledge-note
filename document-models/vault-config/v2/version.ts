/**
 * Version 2 of the VaultConfig model. To add version 3, copy this
 * directory to `v3`, set `version: 3` in its `definition.ts`, and list the
 * new version in `../family.ts` and in `../upgrades/index.ts`.
 */
import { vaultConfigModel } from "./definition.js";
import { vaultConfigConfigManagement } from "./modules/config-management.js";

export const vaultConfigV2 = vaultConfigModel.version({
  modules: [vaultConfigConfigManagement],
});
