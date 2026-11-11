import { z } from "zod";
import { Euros, IsoDate, QrToken, Uuid } from "./common";

// ---------------------------------------------------------------------------
// MENU — published by the bridge, read by guests
// ---------------------------------------------------------------------------
// Only what a guest may order: categories/items with visible_online, never the
// coperto row (covers are staff-only), never "Fuori menù" placeholders.
// Unavailable items ARE included with available=false (shown greyed out).

export const MenuIngredient = z.object({
  id: Uuid,
  name: z.string(),
  /** ingredients.price: what it costs as an ADDITION, and the swap credit
   * when removed from a dish (see item-modifiers pricing rules) */
  price: Euros,
});
export type MenuIngredient = z.infer<typeof MenuIngredient>;

export const MenuCategory = z.object({
  id: Uuid,
  name: z.string(),
  sortOrder: z.number().int(),
});
export type MenuCategory = z.infer<typeof MenuCategory>;

export const MenuItem = z.object({
  id: Uuid,
  categoryId: Uuid,
  name: z.string(),
  description: z.string().nullable(),
  /** stored, not shown yet */
  photoUrl: z.string().nullable(),
  /** BASE price (menu_items.price) */
  price: Euros,
  sortOrder: z.number().int(),
  available: z.boolean(),
  allowsVariations: z.boolean(),
  /** The dish's own ingredients (removable when variations are allowed) */
  ingredients: z.array(MenuIngredient),
});
export type MenuItem = z.infer<typeof MenuItem>;

export const LineNote = z.object({ id: Uuid, text: z.string() });
export type LineNote = z.infer<typeof LineNote>;

export const MenuSnapshot = z.object({
  /** Opaque; changes whenever any field below changes */
  version: z.string().min(1),
  generatedAt: IsoDate,
  categories: z.array(MenuCategory),
  items: z.array(MenuItem),
  /** Every ingredient that may be ADDED (available pantry rows) */
  pantry: z.array(MenuIngredient),
  /** Note rapide (line_notes) */
  notes: z.array(LineNote),
});
export type MenuSnapshot = z.infer<typeof MenuSnapshot>;

// ---------------------------------------------------------------------------
// SETTINGS — qr_ordering_settings, as published
// ---------------------------------------------------------------------------

export const PaymentMode = z.enum(["full", "items", "even"]);
export type PaymentMode = z.infer<typeof PaymentMode>;

export const SettingsSnapshot = z.object({
  enabled: z.boolean(),
  /** false: no ingredient edits and no note rapide for guests */
  allowVariations: z.boolean(),
  payModes: z.object({ full: z.boolean(), items: z.boolean(), even: z.boolean() }),
  /** ISO 4217, for the payment provider */
  currency: z.string().length(3),
  /** orders.tax_rate snapshot used for new orders (display only) */
  taxRate: z.number().min(0).max(1),
  updatedAt: IsoDate,
});
export type SettingsSnapshot = z.infer<typeof SettingsSnapshot>;

// ---------------------------------------------------------------------------
// OPEN TABLES — the bridge sends the FULL list every cycle
// ---------------------------------------------------------------------------
// The cloud reconciles: a token not in the list → its session closes; a token
// whose orderId changed → the old session closes and a new one opens (new
// guests at the same table never see the previous bill or cart).
// One entry per table: the whole-table check (subtable null). Split checks
// (12A, 12B) are not offered to guests.

export const OpenTable = z.object({
  qrToken: QrToken,
  tableId: Uuid,
  /** tables.name, e.g. "12" */
  tableLabel: z.string(),
  orderId: Uuid,
  openedAt: IsoDate,
  covers: z.number().int().nonnegative().nullable(),
});
export type OpenTable = z.infer<typeof OpenTable>;

// ---------------------------------------------------------------------------
// BILL — one per open table, pushed whenever it changes
// ---------------------------------------------------------------------------

export const BillLine = z.object({
  /** order_items.id */
  id: Uuid,
  /** custom_name ?? menu_items.name */
  name: z.string(),
  quantity: z.number().int().positive(),
  /** charged per unit, modifiers included (order_items.unit_price) */
  unit_price: Euros,
  /** null = unpaid */
  paid_by_payment_id: Uuid.nullable(),
  fraction_of: z.number().int().nullable(),
  modifiers: z.array(z.object({ name: z.string(), isRemoval: z.boolean() })),
  notes: z.string().nullable(),
  source: z.enum(["staff", "qr"]),
  /** the coperto line: shown read-only, never editable by guests */
  isCoperto: z.boolean(),
  createdAt: IsoDate,
});
export type BillLine = z.infer<typeof BillLine>;

export const BillPayment = z.object({
  id: Uuid,
  kind: z.enum(["even", "items", "full"]),
  amount: Euros,
  method: z.enum(["till", "online"]),
  createdAt: IsoDate,
});
export type BillPayment = z.infer<typeof BillPayment>;

/**
 * Field names on `order`, `lines` and `payments` follow the DB rows on
 * purpose (snake_case where bill-preview reads them), so
 * previewItemsPaymentCents(bill.order, bill.lines, bill.payments, ids) and
 * previewEvenShareCents(bill.order, bill.payments, n) work as-is.
 */
export const BillSnapshot = z.object({
  orderId: Uuid,
  /** Opaque; changes whenever the bill changes */
  version: z.string().min(1),
  order: z.object({
    subtotal: Euros,
    tax: Euros,
    total: Euros,
    tax_rate: z.number().min(0).max(1),
    covers: z.number().int().nonnegative().nullable(),
  }),
  lines: z.array(BillLine),
  payments: z.array(BillPayment),
});
export type BillSnapshot = z.infer<typeof BillSnapshot>;
