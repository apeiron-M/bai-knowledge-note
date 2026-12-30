/**
 * Which documents are a vault's, and which another app's.
 *
 * `window.ph` holds one client and one document cache for every app in a
 * Connect. The vault's stand in both, for the vault's documents only
 * (remote-first.ts): any other document is read and written by Connect's own
 * client, or by whatever its app put there. Both are told apart by the drives
 * Connect lists, whose node trees name their documents.
 */
import {
  extractDriveSlugFromPath,
  findDriveBySlug,
} from "@powerhousedao/reactor-browser";
import type { DriveLike } from "./drive-stub.js";
import { VAULT_APP_ID } from "./drive-stub.js";

type PlaceView = { drives?: readonly DriveLike[]; selectedDriveId?: string };

function place(): PlaceView {
  if (typeof window === "undefined") return {};
  return (window as unknown as { ph?: PlaceView }).ph ?? {};
}

const isVault = (drive: DriveLike): boolean =>
  drive.header.meta?.preferredEditor === VAULT_APP_ID;

/** The ids in a drive's node tree, read once per copy of the drive. */
const nodeIds = new WeakMap<DriveLike, Set<string>>();

function holds(drive: DriveLike, id: string): boolean {
  let ids = nodeIds.get(drive);
  if (!ids) {
    const nodes = (drive.state.global?.nodes ?? []) as { id: string }[];
    ids = new Set(nodes.map((node) => node.id));
    nodeIds.set(drive, ids);
  }
  return drive.header.id === id || drive.header.slug === id || ids.has(id);
}

/**
 * Whether the drive on screen is a vault. The address says so first: it
 * changes when a link is followed, before Connect has selected the drive.
 */
export function vaultOnScreen(): boolean {
  if (typeof window === "undefined") return false;
  const { drives = [], selectedDriveId } = place();
  const path = (window as { location?: Location }).location?.pathname;
  const ref = path ? extractDriveSlugFromPath(path) : undefined;
  const open = ref
    ? (findDriveBySlug(drives as never, ref) as DriveLike | undefined)
    : drives.find((d) => d.header.id === selectedDriveId);
  return open !== undefined && isVault(open);
}

/** Whether `ref` is the id or slug of a listed vault. */
export function isVaultDriveRef(ref: unknown): boolean {
  return (place().drives ?? []).some(
    (d) => isVault(d) && (d.header.id === ref || d.header.slug === ref),
  );
}

/**
 * Whether `id` is for another app to read and write. A document no listed
 * drive names is the vault's only while a vault is on screen: a note made a
 * moment ago is in no tree yet. Anywhere else it is another app's, such as a
 * private draft that Billing keeps in this browser.
 */
export function isAnotherApps(id: string): boolean {
  const holder = (place().drives ?? []).filter((d) => holds(d, id));
  return holder.length > 0 ? !holder.some(isVault) : !vaultOnScreen();
}
