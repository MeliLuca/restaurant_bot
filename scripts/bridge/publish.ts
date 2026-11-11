import type {
  BillLine,
  BillPayment,
  BillSnapshot,
  MenuIngredient,
  MenuItem,
  MenuSnapshot,
  OpenTable,
  SettingsSnapshot,
} from "@rms/qr-contracts";
import { TAX_RATE } from "@/lib/constants";
import type { Sb } from "./local";
import { chunks, fetchAll, iso, versionOf } from "./util";

// ---------------------------------------------------------------------------
// SETTINGS
// ---------------------------------------------------------------------------

export async function loadSettings(sb: Sb): Promise<SettingsSnapshot> {
  const { data, error } = await sb
    .from("qr_ordering_settings")
    .select("*")
    .eq("id", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  // no row = module never set up: publish it as off
  return {
    enabled: data?.enabled ?? false,
    allowVariations: data?.allow_variations ?? false,
    payModes: {
      full: data?.pay_full ?? false,
      items: data?.pay_items ?? false,
      even: data?.pay_even ?? false,
    },
    currency: "EUR",
    taxRate: TAX_RATE,
    updatedAt: iso(data?.updated_at ?? new Date(0).toISOString()),
  };
}

// ---------------------------------------------------------------------------
// MENU
// ---------------------------------------------------------------------------

interface IngredientRow {
  id: string;
  name: string;
  price: number;
  is_available: boolean;
}

interface ItemRow {
  id: string;
  category_id: string;
  name: string;
  description: string | null;
  photo_url: string | null;
  price: number;
  sort_order: number;
  is_available: boolean;
  allows_variations: boolean;
  ingredients: IngredientRow[];
}

const byName = (a: { name: string; id: string }, b: { name: string; id: string }) =>
  a.name.localeCompare(b.name) || a.id.localeCompare(b.id);

const toMenuIngredient = (i: IngredientRow): MenuIngredient => ({
  id: i.id,
  name: i.name,
  price: Number(i.price),
});

/**
 * What guests may order: visible_online categories and items, never the
 * coperto (staff-only) nor "Fuori menù" placeholders. Unavailable dishes stay
 * in with available=false; a dish counts as unavailable when it or any of its
 * own ingredients is out (same rule as the POS menu).
 */
export async function buildMenuSnapshot(sb: Sb): Promise<MenuSnapshot> {
  const categories = await fetchAll((from, to) =>
    sb
      .from("categories")
      .select("id, name, sort_order")
      .eq("visible_online", true)
      .order("sort_order")
      .order("id")
      .range(from, to),
  );
  const visibleCats = new Set(categories.map((c) => c.id));

  const items = (await fetchAll((from, to) =>
    sb
      .from("menu_items")
      .select(
        "id, category_id, name, description, photo_url, price, sort_order, is_available, allows_variations, ingredients(id, name, price, is_available)",
      )
      .eq("visible_online", true)
      .eq("is_coperto", false)
      .eq("is_custom", false)
      .order("sort_order")
      .order("id")
      .range(from, to),
  )) as unknown as ItemRow[];

  const pantry = await fetchAll((from, to) =>
    sb
      .from("ingredients")
      .select("id, name, price, is_available")
      .eq("is_available", true)
      .order("name")
      .order("id")
      .range(from, to),
  );

  const notes = await fetchAll((from, to) =>
    sb
      .from("line_notes")
      .select("id, name")
      .order("sort_order")
      .order("name")
      .range(from, to),
  );

  const content = {
    categories: categories.map((c) => ({ id: c.id, name: c.name, sortOrder: c.sort_order })),
    items: items
      .filter((i) => visibleCats.has(i.category_id))
      .map(
        (i): MenuItem => ({
          id: i.id,
          categoryId: i.category_id,
          name: i.name,
          description: i.description,
          photoUrl: i.photo_url,
          price: Number(i.price),
          sortOrder: i.sort_order,
          available: i.is_available && i.ingredients.every((g) => g.is_available),
          allowsVariations: i.allows_variations,
          ingredients: [...i.ingredients].sort(byName).map(toMenuIngredient),
        }),
      ),
    pantry: (pantry as IngredientRow[]).map(toMenuIngredient),
    notes: notes.map((n) => ({ id: n.id, text: n.name })),
  };
  return { version: versionOf(content), generatedAt: new Date().toISOString(), ...content };
}

// ---------------------------------------------------------------------------
// OPEN TABLES — the whole-table dine-in check (subtable null) of each table
// ---------------------------------------------------------------------------

export async function loadOpenTables(sb: Sb): Promise<OpenTable[]> {
  const rows = await fetchAll((from, to) =>
    sb
      .from("orders")
      .select("id, table_id, opened_at, covers, tables!inner(id, name, qr_token)")
      .eq("status", "open")
      .eq("order_type", "dine_in")
      .is("subtable", null)
      .not("table_id", "is", null)
      .order("opened_at")
      .order("id")
      .range(from, to),
  );
  const seen = new Set<string>();
  const out: OpenTable[] = [];
  for (const r of rows as unknown as Array<{
    id: string;
    opened_at: string;
    covers: number | null;
    tables: { id: string; name: string; qr_token: string };
  }>) {
    // one per table (a unique index already guarantees it; belt and braces)
    if (seen.has(r.tables.id)) continue;
    seen.add(r.tables.id);
    out.push({
      qrToken: r.tables.qr_token,
      tableId: r.tables.id,
      tableLabel: r.tables.name,
      orderId: r.id,
      openedAt: iso(r.opened_at),
      covers: r.covers,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// BILLS
// ---------------------------------------------------------------------------

interface BillItemRow {
  id: string;
  order_id: string;
  quantity: number;
  unit_price: number;
  paid_by_payment_id: string | null;
  fraction_of: number | null;
  notes: string | null;
  custom_name: string | null;
  source: "staff" | "qr";
  created_at: string;
  menu_items: { name: string; is_coperto: boolean } | null;
  order_item_modifiers: Array<{ id: string; name: string; is_removal: boolean }>;
}

/** One BillSnapshot per order id (orders that no longer exist are skipped). */
export async function buildBills(sb: Sb, orderIds: string[]): Promise<BillSnapshot[]> {
  if (orderIds.length === 0) return [];
  const orders: Array<{
    id: string;
    subtotal: number;
    tax: number;
    total: number;
    tax_rate: number;
    covers: number | null;
  }> = [];
  const items: BillItemRow[] = [];
  const payments: Array<{
    id: string;
    order_id: string;
    kind: "even" | "items" | "full";
    amount: number;
    method: "till" | "online";
    created_at: string;
  }> = [];

  for (const ids of chunks(orderIds)) {
    const [o, it, p] = await Promise.all([
      sb.from("orders").select("id, subtotal, tax, total, tax_rate, covers").in("id", ids),
      fetchAll((from, to) =>
        sb
          .from("order_items")
          .select(
            "id, order_id, quantity, unit_price, paid_by_payment_id, fraction_of, notes, custom_name, source, created_at, menu_items(name, is_coperto), order_item_modifiers(id, name, is_removal)",
          )
          .in("order_id", ids)
          .order("created_at")
          .order("id")
          .range(from, to),
      ),
      fetchAll((from, to) =>
        sb
          .from("order_payments")
          .select("id, order_id, kind, amount, method, created_at")
          .in("order_id", ids)
          .order("created_at")
          .order("id")
          .range(from, to),
      ),
    ]);
    if (o.error) throw new Error(o.error.message);
    orders.push(...o.data);
    items.push(...(it as unknown as BillItemRow[]));
    payments.push(...p);
  }

  return orders.map((o) => {
    const lines = items
      .filter((i) => i.order_id === o.id)
      .map(
        (i): BillLine => ({
          id: i.id,
          name: i.custom_name ?? i.menu_items?.name ?? "?",
          quantity: i.quantity,
          unit_price: Number(i.unit_price),
          paid_by_payment_id: i.paid_by_payment_id,
          fraction_of: i.fraction_of,
          // removals first, as variationsToModifiers emits them
          modifiers: [...i.order_item_modifiers]
            .sort(
              (a, b) => Number(b.is_removal) - Number(a.is_removal) || a.id.localeCompare(b.id),
            )
            .map((m) => ({ name: m.name, isRemoval: m.is_removal })),
          notes: i.notes,
          source: i.source,
          isCoperto: i.menu_items?.is_coperto ?? false,
          createdAt: iso(i.created_at),
        }),
      );
    const pays = payments
      .filter((p) => p.order_id === o.id)
      .map(
        (p): BillPayment => ({
          id: p.id,
          kind: p.kind,
          amount: Number(p.amount),
          method: p.method,
          createdAt: iso(p.created_at),
        }),
      );
    const content = {
      orderId: o.id,
      order: {
        subtotal: Number(o.subtotal),
        tax: Number(o.tax),
        total: Number(o.total),
        tax_rate: Number(o.tax_rate),
        covers: o.covers,
      },
      lines,
      payments: pays,
    };
    return { ...content, version: versionOf(content) };
  });
}
