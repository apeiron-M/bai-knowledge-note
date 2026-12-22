import { startDriveAppInstall } from "../../shared/drive-app-install.js";
import { isBrowserHost, isDesktopHost } from "../../shared/host-config.js";
import { VAULT_APP_ID } from "./drive-stub.js";

/** What the vault installs with, instead of its module's and its drive's. */
export const VAULT_APP = {
  appId: VAULT_APP_ID,
  details: {
    // The module's name comes from codegen, without the space.
    name: "Knowledge Vault",
    // The vault drive's icon is 128 px, too small to install with.
    icon: () =>
      import("./vault-install-icon.js").then((m) => m.VAULT_INSTALL_ICON),
  },
};

/** Installs drive apps under their own names, in Connect only (index.ts). */
export function startVaultAppInstall(): void {
  if (isDesktopHost() || isBrowserHost()) return;
  startDriveAppInstall(VAULT_APP);
}
