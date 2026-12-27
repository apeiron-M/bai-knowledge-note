/**
 * Address → ENS name, for the addresses shown in the Access view.
 *
 * The stack cannot do this for an arbitrary address: `useRenownAuth().ensName`
 * answers only for the signed-in user, and `ENSInfo` is a field on `User`
 * rather than a resolver. So this follows the same public-gateway approach
 * `@powerhousedao/auth-editor` uses, with two things it lacks:
 *
 *  - **In-flight de-duplication.** A table showing the same address twice (as
 *    a grantee and as the granter, which is common) otherwise fires two
 *    identical requests. `lookupEns` shares one, with the signer badges too.
 *  - **Seeding from a trusted local source.** The signed-in user's ENS name is
 *    already known from Renown, so `seedEns` primes the cache and no network
 *    call is made for your own address.
 *
 * ⚠ **This sends addresses to a third party**: see `shared/ens-lookup.ts`,
 * which makes the request and says how to turn it off. Failure is always
 * silent — callers fall back to the address.
 */
import { useEffect, useState } from "react";
import { lookupEns } from "../../../shared/ens-lookup.js";

const cache = new Map<string, string | null>();

/** Prime the cache from a source that already knows, e.g. Renown. */
export function seedEns(address: string, name: string | undefined): void {
  if (!address) return;
  cache.set(address.toLowerCase(), name ?? null);
}

export async function resolveEns(address: string): Promise<string | null> {
  if (!address) return null;
  const key = address.toLowerCase();

  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const name = (await lookupEns(address))?.name ?? null;
  cache.set(key, name);
  return name;
}

/** Resolved ENS name, or null while pending and on failure. */
export function useEnsName(address: string | undefined): string | null {
  const [name, setName] = useState<string | null>(() =>
    address ? (cache.get(address.toLowerCase()) ?? null) : null,
  );

  const [previous, setPrevious] = useState(address);
  if (previous !== address) {
    setPrevious(address);
    if (!address) setName(null);
  }
  useEffect(() => {
    if (!address) return;
    let live = true;
    void resolveEns(address).then((n) => {
      if (live) setName(n);
    });
    return () => {
      live = false;
    };
  }, [address]);

  return name;
}

/**
 * How an address should read in prose: "noroc.eth (0xbb63…2ae8)", or the short
 * address alone when there is no ENS name.
 *
 * Used for confirmations and errors, where a bare 0xbb63738f… tells an admin
 * nothing about who they just changed. Resolution is cached and seeded, so in
 * practice this is a map lookup rather than a request.
 */
export async function describeAddress(address: string): Promise<string> {
  const shortForm =
    address.length > 12 ? `${address.slice(0, 6)}…${address.slice(-4)}` : address;
  const name = await resolveEns(address);
  return name ? `${name} (${shortForm})` : shortForm;
}
