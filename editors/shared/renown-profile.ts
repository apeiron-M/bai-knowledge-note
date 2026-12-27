/**
 * The Renown profile behind an address: the name and picture renown.id shows.
 * A person without one is looked up in ENS instead.
 *
 * Asks the Renown that Connect itself signs in with. Uses only what every
 * Powerhouse 6.3 host offers, so the badge does not depend on a Connect patch.
 */
import { useRenown } from "@powerhousedao/reactor-browser";
import { useEffect, useState } from "react";
import { lookupEns } from "./ens-lookup.js";
import type { HexAddress, ProfileLike } from "./identity.js";

const profiles = new Map<string, Promise<ProfileLike>>();

/** Null when Renown answers that there is no profile, undefined when it does not answer. */
async function fetchProfile(baseUrl: string, address: HexAddress): Promise<ProfileLike> {
  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/api/profile`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ethAddress: address }),
    });
    if (!response.ok) return undefined;
    return ((await response.json()) as { profile?: ProfileLike }).profile;
  } catch {
    return undefined;
  }
}

/** One request per person: the same few addresses sign thousands of operations. */
export function loadProfile(baseUrl: string, address: HexAddress): Promise<ProfileLike> {
  const key = `${baseUrl} ${address.toLowerCase()}`;
  const known = profiles.get(key);
  if (known) return known;
  const loading = fetchProfile(baseUrl, address).then((profile) => {
    // Not reachable is not an answer, so a later badge asks again.
    if (profile === undefined) profiles.delete(key);
    return profile;
  });
  profiles.set(key, loading);
  return loading;
}

/**
 * Renown first. ENS only when Renown says there is no profile: an outage must
 * not send every signer's address to the ENS service.
 */
export async function loadIdentity(baseUrl: string, address: HexAddress): Promise<ProfileLike> {
  const profile = await loadProfile(baseUrl, address);
  return profile === null ? lookupEns(address) : profile;
}

/** Undefined while it loads, and for an address neither Renown nor ENS knows. */
export function useProfile(address: HexAddress | undefined): ProfileLike {
  const baseUrl = useRenown()?.baseUrl;
  // Kept with the address it answers for: a badge that moves on to another
  // person must not show the previous name while the next one loads.
  const [loaded, setLoaded] = useState<{ address: HexAddress; baseUrl: string; profile: ProfileLike }>();

  useEffect(() => {
    if (!address || !baseUrl) return;
    let cancelled = false;
    void loadIdentity(baseUrl, address).then((profile) => {
      if (!cancelled) setLoaded({ address, baseUrl, profile });
    });
    return () => {
      cancelled = true;
    };
  }, [address, baseUrl]);

  return loaded?.address === address && loaded?.baseUrl === baseUrl ? loaded?.profile : undefined;
}
