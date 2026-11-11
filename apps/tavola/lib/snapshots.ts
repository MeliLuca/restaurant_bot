import type { MenuIngredient, MenuItem, MenuSnapshot, SettingsSnapshot } from "@rms/qr-contracts";
import { db, type Db } from "./db";
import { ApiError } from "./http";
import { paymentsAvailable } from "./payments/registry";

// What the bridge last published. The menu can hold thousands of items, so the
// parsed copy is cached per version and only the version is read per request.

export interface MenuIndex {
  snapshot: MenuSnapshot;
  items: Map<string, MenuItem>;
  pantry: Map<string, MenuIngredient>;
  notes: Map<string, string>;
  /** filtered copy for guests (variations off), JSON, per allowVariations */
  guestJson: Map<boolean, string>;
}

const cache: { version?: string; index?: MenuIndex } = {};

export async function getSettings(sql: Db = db()): Promise<SettingsSnapshot | null> {
  const [row] = await sql<{ data: SettingsSnapshot }[]>`select data from settings_snapshot where id`;
  return row?.data ?? null;
}

export async function getMenuVersion(sql: Db = db()): Promise<string | null> {
  const [row] = await sql<{ version: string }[]>`select version from menu_snapshot where id`;
  return row?.version ?? null;
}

export async function getMenu(sql: Db = db()): Promise<MenuIndex | null> {
  const version = await getMenuVersion(sql);
  if (!version) return null;
  if (cache.version === version && cache.index) return cache.index;
  const [row] = await sql<{ data: MenuSnapshot }[]>`select data from menu_snapshot where id`;
  if (!row) return null;
  const snapshot = row.data;
  const index: MenuIndex = {
    snapshot,
    items: new Map(snapshot.items.map((i) => [i.id, i])),
    pantry: new Map(snapshot.pantry.map((i) => [i.id, i])),
    notes: new Map(snapshot.notes.map((n) => [n.id, n.text])),
    guestJson: new Map(),
  };
  cache.version = version;
  cache.index = index;
  return index;
}

/** The menu a guest may see: with variations off, no pantry, no notes and
 * every item allowsVariations=false. */
export function guestMenuJson(menu: MenuIndex, allowVariations: boolean): string {
  const hit = menu.guestJson.get(allowVariations);
  if (hit) return hit;
  const m = menu.snapshot;
  const out: MenuSnapshot = allowVariations
    ? m
    : { ...m, pantry: [], notes: [], items: m.items.map((i) => ({ ...i, allowsVariations: false })) };
  const s = JSON.stringify(out);
  menu.guestJson.set(allowVariations, s);
  return s;
}

/** The module as a guest sees it: switched on, with a menu. */
export async function requireModule(sql: Db = db()): Promise<{ settings: SettingsSnapshot; menu: MenuIndex }> {
  const settings = await getSettings(sql);
  if (!settings || !settings.enabled) {
    throw new ApiError("module_disabled", "Ordini dal tavolo non disponibili");
  }
  const menu = await getMenu(sql);
  if (!menu) throw new ApiError("module_disabled", "Menù non ancora disponibile");
  // no usable provider here → no "Paga", whatever staff switched on
  if (!paymentsAvailable()) {
    return { settings: { ...settings, payModes: { full: false, items: false, even: false } }, menu };
  }
  return { settings, menu };
}

export const ONLINE_WINDOW_SECONDS = 30;

export async function restaurantOnline(sql: Db = db()): Promise<boolean> {
  const [row] = await sql<{ online: boolean }[]>`
    select last_seen_at > now() - make_interval(secs => ${ONLINE_WINDOW_SECONDS}) as online
    from bridge_heartbeat where id`;
  return row?.online ?? false;
}

/** test hook */
export function resetMenuCache(): void {
  cache.version = undefined;
  cache.index = undefined;
}
