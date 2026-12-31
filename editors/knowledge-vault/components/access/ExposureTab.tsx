/**
 * Goal 1 of the audit: "is anything exposed?"
 *
 * The verdict is the visual anchor and the findings are RANKED, because an
 * unordered list of things-that-might-be-wrong is the same cognitive load as no
 * list. Every finding is computed from live state — none is hardcoded — so this
 * tab cannot claim a problem that is already fixed, or miss one that is not.
 */
import { Card, Hint, SectionHeader, SeverityPill, short } from "./parts.js";
import { AccessRoster } from "./AccessRoster.js";
import type { Grant, Level, Protection } from "./use-auth-api.js";
import { LEVEL_RANK } from "./use-auth-api.js";

type Finding = {
  severity: "critical" | "warning" | "ok";
  title: string;
  detail: string;
  fix: string;
  /** What whoever runs the workspace needs to do it: folded away */
  technical?: string;
};

const SEVERITY_ORDER = { critical: 0, warning: 1, ok: 2 } as const;

export function buildFindings(
  protection: Protection | null,
  grants: Grant[],
  documentCount: number,
  viewerIsSupremeAdmin: boolean,
): Finding[] {
  const out: Finding[] = [];
  const admins = grants.filter((g) => LEVEL_RANK[g.permission] >= LEVEL_RANK.ADMIN);
  const writers = grants.filter((g) => LEVEL_RANK[g.permission] >= LEVEL_RANK.WRITE);

  if (protection && !protection.protected) {
    out.push({
      severity: "critical",
      title: "This vault is open to anyone who can reach your workspace",
      detail:
        `Nobody's access is checked here, neither for reading nor for changing. ` +
        `All ${documentCount || "?"} documents can be read, edited and deleted without signing in.`,
      fix: "First give the people below access, then ask whoever runs your workspace to turn protection on. The other way round locks everyone out.",
      technical: "The setting is DEFAULT_PROTECTION=true.",
    });
  } else if (protection?.protected) {
    out.push({
      severity: "ok",
      title: "The vault is protected",
      detail:
        "Only the addresses granted below, the owner and the workspace's administrators can reach it.",
      fix: "",
    });
  }

  if (protection?.protected && grants.length === 0) {
    out.push({
      severity: "warning",
      title: "No grants exist",
      detail:
        "Nobody can read this vault except the workspace's administrators. If there are none, or their keys are lost, nobody can open it.",
      fix: "Grant at least one address READ under People.",
    });
  }

  // A supreme admin from the server's ADMINS list administers the vault
  // perfectly well without a grant, so the absence of an ADMIN row is only a
  // problem when nobody is administering it at all. Reporting it as a warning
  // regardless is what pushes an admin into granting themselves a row they
  // never needed.
  if (admins.length === 0 && protection?.protected) {
    out.push(
      viewerIsSupremeAdmin
        ? {
            severity: "ok",
            title: "Managed by the workspace's administrators",
            detail:
              "You are one of the workspace's administrators, who can always do everything here. You need no grant, and giving yourself one changes nothing about your access.",
            fix: "Optional: give a trusted address ADMIN, so somebody else can manage access too.",
          }
        : {
            severity: "warning",
            title: "This vault has no administrator of its own",
            detail:
              "Only the workspace's administrators can manage access, and who they are can't be changed from here.",
            fix: "Grant a trusted address ADMIN so access can be managed from this screen.",
          },
    );
  } else if (admins.length === 1) {
    out.push({
      severity: viewerIsSupremeAdmin ? "ok" : "warning",
      title: viewerIsSupremeAdmin
        ? "One administrator, plus the workspace's administrators"
        : "Only one administrator",
      detail: viewerIsSupremeAdmin
        ? `${short(admins[0].userAddress)} holds the only ADMIN grant. You also manage this vault as one of the workspace's administrators, so a lost key locks nobody out.`
        : `${short(admins[0].userAddress)} holds the only ADMIN grant. If that key is lost, nobody can grant or revoke access any more, and that can't be undone from here.`,
      fix: viewerIsSupremeAdmin
        ? ""
        : "Grant a second trusted address ADMIN.",
    });
  }

  if (writers.length > 0) {
    out.push({
      severity: "ok",
      title: `${writers.length} address${writers.length === 1 ? "" : "es"} can write`,
      detail:
        "Everyone else with access is read-only. Write covers creating, editing and deleting anything in the vault.",
      fix: "",
    });
  }

  return out.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

export function ExposureTab({
  protection,
  grants,
  documentCount,
  driveName,
  myAddress,
  viewerIsSupremeAdmin,
  busy,
  onChangeLevel,
  onRevoke,
}: {
  protection: Protection | null;
  grants: Grant[];
  documentCount: number;
  driveName: string;
  myAddress: string;
  viewerIsSupremeAdmin: boolean;
  busy: boolean;
  onChangeLevel: (address: string, level: Level) => void;
  onRevoke: (address: string) => void;
}) {
  const findings = buildFindings(
    protection,
    grants,
    documentCount,
    viewerIsSupremeAdmin,
  );
  const exposed = protection !== null && !protection.protected;

  return (
    <div className="flex flex-col gap-4">
      {/* The anchor. One thing to look at first, by contrast and scale. */}
      <Card tone={exposed ? "alarm" : protection?.protected ? "ok" : undefined}>
        <p
          className="text-[11px] font-medium uppercase tracking-wide"
          style={{ color: "var(--bai-text-tertiary)" }}
        >
          {driveName}
        </p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight">
          {exposed
            ? "⚠ Open to anyone on the network"
            : protection?.protected
              ? "Protected"
              : "Protection state unknown"}
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--bai-text-secondary)" }}>
          {documentCount ? `${documentCount} documents · ` : ""}
          {grants.length} grant{grants.length === 1 ? "" : "s"} ·{" "}
          {exposed
            ? "anonymous read, write and delete"
            : "only the people listed here and the workspace's administrators"}
        </p>
        {protection?.ownerAddress ? (
          <Hint>
            Owner {short(protection.ownerAddress)} — an implicit administrator,
            separate from the grants list.
          </Hint>
        ) : null}
      </Card>

      <Card>
        <SectionHeader
          title="Everyone with access"
          subtitle="Change a role or remove access without leaving this page."
          right={
            <span
              className="rounded-md px-2 py-1 font-mono text-xs"
              style={{
                backgroundColor: "var(--bai-hover)",
                color: "var(--bai-text-tertiary)",
              }}
            >
              {grants.length} grant{grants.length === 1 ? "" : "s"}
            </span>
          }
        />
        <AccessRoster
          grants={grants}
          ownerAddress={protection?.ownerAddress ?? null}
          myAddress={myAddress}
          viewerIsSupremeAdmin={viewerIsSupremeAdmin}
          busy={busy}
          onChangeLevel={onChangeLevel}
          onRevoke={onRevoke}
        />
      </Card>

      <div>
        <SectionHeader
          title="Findings"
          subtitle="Checked when you opened this page, the most serious first."
        />
        <ul className="flex flex-col gap-2">
          {findings.map((f) => (
            <li
              key={f.title}
              className="rounded-xl border p-4"
              style={{
                borderColor: "var(--bai-border)",
                backgroundColor: "var(--bai-surface)",
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium leading-snug">{f.title}</p>
                <SeverityPill severity={f.severity} />
              </div>
              <p
                className="mt-1.5 text-xs leading-relaxed"
                style={{ color: "var(--bai-text-tertiary)" }}
              >
                {f.detail}
              </p>
              {f.fix ? (
                <p
                  className="mt-2 flex gap-1.5 text-xs font-medium leading-relaxed"
                  style={{ color: "var(--bai-accent)" }}
                >
                  <span aria-hidden>→</span>
                  <span>{f.fix}</span>
                </p>
              ) : null}
              {f.technical ? (
                <details
                  className="mt-2 text-xs"
                  style={{ color: "var(--bai-text-muted)" }}
                >
                  <summary className="cursor-pointer">
                    Technical details
                  </summary>
                  <p className="mt-1">{f.technical}</p>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
