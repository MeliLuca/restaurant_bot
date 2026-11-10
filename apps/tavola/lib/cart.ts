import {
  MAX_LINE_QUANTITY,
  MAX_ROUND_LINES,
  type AddCartLineBody,
  type CartLineView,
  type MenuItem,
  type SettingsSnapshot,
} from "@rms/qr-contracts";
import { unitPriceWithModifiers } from "@/lib/money";
import { variationsToModifiers } from "@/lib/pos/variation-selection";
import { db, uuids, type Db } from "./db";
import { ApiError } from "./http";
import type { MenuIndex } from "./snapshots";

export interface CartLineRow {
  id: string;
  session_id: string;
  device_id: string;
  menu_item_id: string;
  quantity: number;
  removed_ingredient_ids: string[];
  added_ingredient_ids: string[];
  note_ids: string[];
  created_at: Date;
}

export interface ValidLine {
  item: MenuItem;
  removed: string[];
  added: string[];
  notes: string[];
}

const canon = (ids: string[]) => Array.from(new Set(ids.map((i) => i.toLowerCase()))).sort();

/** The coperto is staff-only; the bridge never publishes it, this is a second
 * guard in case a row slips through. */
export function looksLikeCoperto(item: MenuItem): boolean {
  return /^\s*coperto\b/i.test(item.name);
}

/**
 * Check a guest's line against the published menu and the switches. Never
 * reads a price from the guest: only ids.
 */
export function validateLine(
  body: Pick<AddCartLineBody, "menuItemId" | "removedIngredientIds" | "addedIngredientIds" | "noteIds">,
  menu: MenuIndex,
  settings: SettingsSnapshot,
): ValidLine {
  const item = menu.items.get(body.menuItemId.toLowerCase());
  if (!item || looksLikeCoperto(item)) throw new ApiError("not_found", "Piatto non presente nel menù");
  if (!item.available) throw new ApiError("invalid", "Piatto non disponibile");
  const removed = canon(body.removedIngredientIds);
  const added = canon(body.addedIngredientIds);
  const notes = canon(body.noteIds);
  const hasVariations = removed.length + added.length + notes.length > 0;
  if (hasVariations && !settings.allowVariations) {
    throw new ApiError("variations_disabled", "Le variazioni non sono attive");
  }
  if (hasVariations && !item.allowsVariations) {
    throw new ApiError("variations_disabled", "Questo piatto non si può modificare");
  }
  const own = new Set(item.ingredients.map((i) => i.id));
  if (removed.some((id) => !own.has(id))) {
    throw new ApiError("invalid", "Si possono togliere solo ingredienti del piatto");
  }
  if (added.some((id) => own.has(id) || !menu.pantry.has(id))) {
    throw new ApiError("invalid", "Ingrediente aggiunto non disponibile");
  }
  if (notes.some((id) => !menu.notes.has(id))) throw new ApiError("invalid", "Nota non valida");
  return { item, removed, added, notes };
}

/** PREVIEW per unit, same rules as the POS (the bridge computes the real one). */
export function previewUnitPrice(
  item: MenuItem,
  removed: string[],
  added: string[],
  menu: MenuIndex,
): number {
  const modifiers = variationsToModifiers(item.ingredients, menu.snapshot.pantry, {
    removedIds: removed,
    addedIds: added,
  });
  return unitPriceWithModifiers(item.price, modifiers);
}

function nameOf(id: string, item: MenuItem | undefined, menu: MenuIndex): string {
  return item?.ingredients.find((i) => i.id === id)?.name ?? menu.pantry.get(id)?.name ?? "?";
}

export function lineView(
  row: CartLineRow,
  labels: Map<string, string>,
  me: string,
  menu: MenuIndex,
): CartLineView {
  const item = menu.items.get(row.menu_item_id);
  return {
    lineId: row.id,
    menuItemId: row.menu_item_id,
    name: item?.name ?? "Piatto non più disponibile",
    quantity: row.quantity,
    removed: row.removed_ingredient_ids.map((id) => ({ id, name: nameOf(id, item, menu) })),
    added: row.added_ingredient_ids.map((id) => ({ id, name: nameOf(id, item, menu) })),
    notes: row.note_ids.map((id) => ({ id, text: menu.notes.get(id) ?? "?" })),
    unitPrice: item ? previewUnitPrice(item, row.removed_ingredient_ids, row.added_ingredient_ids, menu) : 0,
    addedBy: { deviceId: row.device_id, label: labels.get(row.device_id) ?? "?" },
    mine: row.device_id === me,
  };
}

export async function deviceLabels(sessionId: string, sql: Db = db()): Promise<Map<string, string>> {
  const rows = await sql<{ id: string; label: string }[]>`
    select id, label from devices where session_id = ${sessionId}`;
  return new Map(rows.map((r) => [r.id, r.label]));
}

export async function cartRows(sessionId: string, sql: Db = db()): Promise<CartLineRow[]> {
  return sql<CartLineRow[]>`
    select * from cart_lines where session_id = ${sessionId} order by created_at, id`;
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/**
 * Add a line, or merge it into this phone's identical line (same dish, same
 * variations, same notes): quantities add up, never past MAX_LINE_QUANTITY.
 */
export async function addLine(
  tx: Db,
  sessionId: string,
  deviceId: string,
  line: ValidLine,
  quantity: number,
): Promise<CartLineRow> {
  const rows = await tx<CartLineRow[]>`
    select * from cart_lines where session_id = ${sessionId} for update`;
  const twin = rows.find(
    (r) =>
      r.device_id === deviceId &&
      r.menu_item_id === line.item.id &&
      sameIds(canon(r.removed_ingredient_ids), line.removed) &&
      sameIds(canon(r.added_ingredient_ids), line.added) &&
      sameIds(canon(r.note_ids), line.notes),
  );
  if (twin) {
    const q = twin.quantity + quantity;
    if (q > MAX_LINE_QUANTITY) {
      throw new ApiError("invalid", `Massimo ${MAX_LINE_QUANTITY} per riga`);
    }
    const [r] = await tx<CartLineRow[]>`
      update cart_lines set quantity = ${q}, updated_at = now()
      where id = ${twin.id} returning *`;
    return r!;
  }
  if (rows.length >= MAX_ROUND_LINES) {
    throw new ApiError("invalid", `Massimo ${MAX_ROUND_LINES} righe nel carrello`);
  }
  const [r] = await tx<CartLineRow[]>`
    insert into cart_lines (session_id, device_id, menu_item_id, quantity,
      removed_ingredient_ids, added_ingredient_ids, note_ids)
    values (${sessionId}, ${deviceId}, ${line.item.id}, ${quantity},
      ${uuids(tx, line.removed)}, ${uuids(tx, line.added)}, ${uuids(tx, line.notes)})
    returning *`;
  return r!;
}
