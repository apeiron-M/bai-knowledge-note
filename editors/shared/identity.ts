/**
 * Pure helpers for showing WHO is behind an operation.
 *
 * A signed operation carries three identity facts: the user address the
 * signing app claims to act for, the app's did:key that actually produced
 * the signature, and the app's (unsigned) name. Readers care about the
 * first — a person, ideally by their Renown name and avatar — so that is what
 * the UI leads with; the key stays available in tooltips for verification.
 */

/**
 * The part of a Renown profile the badge reads. `name` and `avatarUrl` are what
 * renown.id shows; a Renown that does not send them yet has the other two. An
 * ENS lookup fills the same two for a person without a profile.
 */
export type ProfileLike = {
  name?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
  userImage?: string | null;
} | null | undefined;

export type HexAddress = `0x${string}`;

/** `true` for a 20-byte hex address — the only thing Renown can resolve. */
export function isHexAddress(value: string | null | undefined): value is HexAddress {
  return typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
}

/** `0xadbA7C2F…0BcA4` — six leading, four trailing. */
export function shortAddress(address: string): string {
  return address.length > 12
    ? `${address.slice(0, 6)}…${address.slice(-4)}`
    : address;
}

/**
 * What to print for an address: the name renown.id shows when there
 * is a profile (or the ENS name when there is none), else its username, else the shortened address. Never the empty string.
 */
export function identityLabel(address: string | null, profile: ProfileLike): string | null {
  if (!address) return null;
  const name = profile?.name?.trim() || profile?.username?.trim();
  return name || shortAddress(address);
}

/** The picture renown.id shows, else the one the person set. */
export function identityAvatar(profile: ProfileLike): string | null {
  return profile?.avatarUrl || profile?.userImage || null;
}

/**
 * One-line "acting through" description: the app that signed and, when
 * known, the key it signed with — the verifiable half of the identity.
 */
export function viaLabel(app: string | null, key: string | null, shortKey: (k: string) => string): string | null {
  if (app && key) return `${app} · ${shortKey(key)}`;
  if (app) return app;
  if (key) return shortKey(key);
  return null;
}
