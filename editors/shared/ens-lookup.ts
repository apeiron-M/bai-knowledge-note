/**
 * Address → ENS name and picture, for the Access view and for signers who have
 * no Renown profile.
 *
 * ⚠ **This sends addresses to a third party** (`api.ensideas.com`). The vault's
 * contributor addresses are already visible in its own audit log, but that is
 * not the same as handing them to an external service, so it is stated here
 * rather than buried. `VITE_ENS_LOOKUP=off` stops it, but only where a build
 * fills in `import.meta.env`: the dev server, or a Connect that bundles this
 * package. A Connect that loads the package from the registry has no such env.
 */

export type EnsProfile = { name: string | null; avatarUrl: string | null };

/** Set VITE_ENS_LOOKUP=off to show raw addresses and make no external call. */
function ensLookupEnabled(): boolean {
  const env =
    typeof import.meta !== "undefined"
      ? (import.meta as { env?: Record<string, string> }).env
      : undefined;
  return env?.VITE_ENS_LOOKUP !== "off";
}

const GATEWAY = "https://api.ensideas.com/ens/resolve/";

const lookups = new Map<string, Promise<EnsProfile | undefined>>();

async function fetchEns(address: string): Promise<EnsProfile | undefined> {
  try {
    const res = await fetch(`${GATEWAY}${encodeURIComponent(address)}`);
    if (!res.ok) return undefined;
    const body = (await res.json()) as { name?: string | null; avatar?: string | null };
    return { name: body.name ?? null, avatarUrl: body.avatar ?? null };
  } catch {
    return undefined;
  }
}

/**
 * One request per address, shared by everyone who asks. Undefined when the
 * lookup is off or failed; a failure is not kept, so a later caller asks again.
 */
export function lookupEns(address: string): Promise<EnsProfile | undefined> {
  if (!address || !ensLookupEnabled()) return Promise.resolve(undefined);
  const key = address.toLowerCase();
  const known = lookups.get(key);
  if (known) return known;
  const loading = fetchEns(address).then((ens) => {
    if (!ens) lookups.delete(key);
    return ens;
  });
  lookups.set(key, loading);
  return loading;
}
