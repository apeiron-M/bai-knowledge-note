import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  driveUrlOf,
  installableApp,
  manifestOf,
  type DriveApp,
  type InstallableDrive,
} from "./drive-app-install.js";

const listeners = vi.hoisted(() => new Map<string, () => void>());
const store = vi.hoisted((): Record<string, unknown> => ({}));
vi.mock("@powerhousedao/reactor-browser", () => ({
  ensurePHStore: () => store,
  subscribePHStore: (_store: unknown, listener: () => void, key: string) => {
    listeners.set(key, listener);
    return () => listeners.delete(key);
  },
}));

const SITE = "https://knowledge-vault.vetra.io";
const ATELIER = "EV-hvCWqnmfFbdR6TsBkC3TrYCxCsJx84D_dzsSrybI";
const drive = (
  id: string,
  name: string,
  preferredEditor?: string,
  icon: string | null = "data:image/svg+xml,x",
): InstallableDrive => ({
  header: { id, name, meta: { preferredEditor } },
  state: { global: { icon } },
});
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

describe("the app a drive installs as", () => {
  it.each(SITE_APPS)(
    "%s (%s) installs on its own",
    (id, _name, _app, slug, installedName) => {
      const found = installableApp(
        id,
        DRIVES,
        APPS,
        `${SITE}/d/${slug}/some-document?x=1`,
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

  it("keeps the id when the drive's URL changes", () => {
    const at = (slug: string) =>
      manifestOf(
        installableApp("billing-id", DRIVES, APPS, `${SITE}/d/${slug}`)!,
        [],
      );
    expect(at("billing").id).toBe(at("invoices").id);
  });

  it("uses the drive's name when several drives open in the same app", () => {
    const drives = [...DRIVES, drive("ledger-id", "Billing Ledger", "billing")];
    const name = (id: string) =>
      installableApp(id, drives, APPS, `${SITE}/d/x`)?.name;
    expect(name("ledger-id")).toBe("Billing Ledger");
    expect(name("bd-id")).toBe("Power BD");
  });

  it("leaves Connect's own manifest for a page without a drive app", () => {
    const plain = [drive("plain-id", "Files")];
    expect(installableApp(undefined, DRIVES, APPS, `${SITE}/`)).toBeNull();
    expect(
      installableApp("plain-id", plain, APPS, `${SITE}/d/files`),
    ).toBeNull();
    expect(
      installableApp("billing-id", DRIVES, [], `${SITE}/d/billing`),
    ).toBeNull();
    expect(
      installableApp("billing-id", DRIVES, APPS, `${SITE}/settings`),
    ).toBeNull();
  });

  it("keeps the base path Connect is served under", () => {
    expect(driveUrlOf("https://x.io/connect/d/billing/doc")).toBe(
      "https://x.io/connect/d/billing",
    );
  });
});

/** The few DOM calls the module makes, on a list of manifest links. */
class FakeLink {
  rel = "";
  href = "";
  constructor(private head: FakeLink[]) {}
  before(link: FakeLink) {
    this.head.splice(this.head.indexOf(this), 0, link);
  }
  remove() {
    this.head.splice(this.head.indexOf(this), 1);
  }
}

describe("the manifest in the page", () => {
  let head: FakeLink[];
  let blobs: Map<string, Blob>;
  let decode: () => Promise<void>;

  const open = async (id: string | undefined, slug: string) => {
    vi.stubGlobal("window", { location: { href: `${SITE}/${slug}` } });
    store.selectedDriveId = id;
    listeners.get("selectedDriveId")?.();
    await vi.dynamicImportSettled();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  /** What the browser reads: the first link whose rel contains "manifest". */
  const inEffect = async () => {
    const link = head.find((l) => l.rel.split(" ").includes("manifest"));
    const blob = blobs.get(link?.href ?? "");
    return blob
      ? (JSON.parse(await blob.text()) as ReturnType<typeof manifestOf>)
      : link?.href;
  };

  beforeEach(async () => {
    vi.resetModules();
    listeners.clear();
    head = [];
    const connect = new FakeLink(head);
    connect.rel = "manifest";
    connect.href = `${SITE}/manifest.webmanifest`;
    head.push(connect);
    blobs = new Map();
    decode = () => Promise.resolve();
    vi.stubGlobal("document", {
      querySelector: (selector: string) =>
        head.find((l) =>
          selector.includes("~=")
            ? l.rel.includes("ph-drive-app")
            : l.rel === "manifest",
        ) ?? null,
      createElement: (tag: string) =>
        tag === "link"
          ? new FakeLink(head)
          : {
              getContext: () => ({ drawImage: () => {} }),
              toDataURL: () => "data:image/png;base64,drawn",
            },
    });
    vi.stubGlobal(
      "Image",
      class {
        naturalWidth = 0;
        naturalHeight = 0;
        decode = () => decode();
      },
    );
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      const url = `blob:${blobs.size}`;
      blobs.set(url, blob as Blob);
      return url;
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.stubGlobal("window", { location: { href: `${SITE}/` } });
    Object.assign(store, {
      drives: DRIVES,
      selectedDriveId: undefined,
      vetraPackageManager: {
        packages: [{ editors: APPS }],
        subscribe: () => () => {},
      },
    });
    const module = await import("./drive-app-install.js");
    module.startDriveAppInstall();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("follows the open drive and gives Connect's back on the home page", async () => {
    expect(await inEffect()).toBe(`${SITE}/manifest.webmanifest`);
    await open("vault-id", "d/powerhouse-knowledge");
    expect(await inEffect()).toMatchObject({ name: "Knowledge Vault" });
    await open("billing-id", "d/billing");
    expect(await inEffect()).toMatchObject({
      name: "Billing",
      start_url: `${SITE}/d/billing`,
    });
    expect(head).toHaveLength(2);
    await open(undefined, "");
    expect(await inEffect()).toBe(`${SITE}/manifest.webmanifest`);
    expect(head).toHaveLength(1);
  });

  it("is out of reach of Connect's own refresh, which looks for the exact rel", async () => {
    await open("billing-id", "d/billing");
    const connectFinds = head.filter((l) => l.rel === "manifest");
    expect(connectFinds.map((l) => l.href)).toEqual([
      `${SITE}/manifest.webmanifest`,
    ]);
  });

  it("uses Connect's icons when the drive has none that can be read", async () => {
    decode = () => Promise.reject(new Error("not an image"));
    await open("billing-id", "d/billing");
    expect(await inEffect()).toMatchObject({
      name: "Billing",
      icons: [
        { src: `${SITE}/pwa-192x192.png` },
        { src: `${SITE}/pwa-512x512.png` },
      ],
    });
  });

  it("drops the app of a drive left before its icons were drawn", async () => {
    let finish = () => {};
    decode = () => new Promise((resolve) => (finish = resolve));
    await open("billing-id", "d/billing");
    const finishBilling = finish;
    decode = () => Promise.resolve();
    await open("bd-id", "d/powerbd");
    finishBilling();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(await inEffect()).toMatchObject({ name: "Power BD" });
    expect(head).toHaveLength(2);
  });
});
