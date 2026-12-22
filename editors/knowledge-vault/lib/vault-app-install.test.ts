import { describe, expect, it } from "vitest";
import {
  installableApp,
  manifestOf,
  type DriveApp,
  type InstallableDrive,
} from "../../shared/drive-app-install.js";
import { VAULT_APP } from "./vault-app-install.js";

const SITE = "https://knowledge-vault.vetra.io";
const ATELIER = "EV-hvCWqnmfFbdR6TsBkC3TrYCxCsJx84D_dzsSrybI";
const DETAILS = new Map([[VAULT_APP.appId, VAULT_APP.details]]);
const drive = (
  id: string,
  name: string,
  preferredEditor: string,
): InstallableDrive => ({ header: { id, name, meta: { preferredEditor } } });
const app = (id: string, name: string): DriveApp => ({ config: { id, name } });

// The apps of knowledge-vault.vetra.io: drive id, drive name, app, page, installed name.
const SITE_APPS = [
  [
    "vault-id",
    "PH Knowledge",
    app("knowledge-vault", "KnowledgeVault"),
    "powerhouse-knowledge",
    "Knowledge Vault",
  ],
  [
    "workflows-id",
    "Workflows",
    app("workflow-studio", "Workflow Studio"),
    "workflows",
    "Workflow Studio",
  ],
  [
    "chat-id",
    "PowerChat",
    app("power-chat", "Power Chat"),
    "powerchat",
    "Power Chat",
  ],
  ["bd-id", "PowerBD", app("power-bd", "Power BD"), "powerbd", "Power BD"],
  [
    ATELIER,
    "PH Atelier",
    app("atelier-office", "Atelier Office"),
    `ph-atelier-${ATELIER}`,
    "Atelier Office",
  ],
  [
    "grants-id",
    "Power Grants",
    app("grant-management", "Grant Management"),
    "grant-management",
    "Grant Management",
  ],
  ["billing-id", "Billing", app("billing", "Billing"), "billing", "Billing"],
] as const;
const DRIVES = SITE_APPS.map(([id, name, a]) => drive(id, name, a.config.id));
const APPS = SITE_APPS.map(([, , a]) => a);

/** The vault package runs this for every app of the site it is installed on. */
describe("the apps of knowledge-vault.vetra.io", () => {
  it.each(SITE_APPS)(
    "%s (%s) installs on its own",
    (id, _name, _app, slug, installedName) => {
      const found = installableApp(
        id,
        DRIVES,
        APPS,
        `${SITE}/d/${slug}/some-document?x=1`,
        DETAILS,
      );
      expect(found).toMatchObject({
        name: installedName,
        url: `${SITE}/d/${slug}`,
      });
    },
  );

  it("gives every app an id, a start URL and a scope of its own", () => {
    const manifests = SITE_APPS.map(([id, , , slug]) =>
      manifestOf(installableApp(id, DRIVES, APPS, `${SITE}/d/${slug}`)!, []),
    );
    for (const key of ["id", "start_url", "scope"] as const) {
      expect(new Set(manifests.map((m) => m[key])).size).toBe(SITE_APPS.length);
    }
    // A scope is a prefix: one inside another would capture the other's pages.
    for (const a of manifests)
      for (const b of manifests)
        if (a !== b) expect(b.scope.startsWith(a.scope)).toBe(false);
  });

  it("installs the vault with a 512 px icon of its own", async () => {
    expect(await VAULT_APP.details.icon()).toMatch(/^data:image\/webp;base64,/);
  });
});
