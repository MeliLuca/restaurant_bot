// Server-side assembly of everything the routing/rendering pipeline needs
// for one order. Used by the /api/print/* route handlers.

import { getSupabase } from "@/lib/supabase/client";
import type {
  Order,
  Printer,
  PrintTemplateRow,
  RestaurantSettings,
} from "@/lib/database.types";
import type { TicketMeta } from "./types";
import type { RoutableItem } from "./route-order";
import { beerSizes, DRAFT_BEER_CATEGORY, printName, type DrinkSize } from "./print-names";

export interface OrderPrintContext {
  order: Order;
  items: RoutableItem[];
  printers: Printer[];
  templates: PrintTemplateRow[];
  settings: RestaurantSettings;
  meta: TicketMeta;
}

type OrderRow = Order & {
  tables: { name: string } | null;
  app_users: { name: string } | null;
};

type ItemRow = {
  quantity: number;
  unit_price: number;
  notes: string | null;
  fraction_of: number | null;
  custom_name: string | null;
  menu_item_id: string | null;
  menu_items: {
    name: string;
    codice: string | null;
    target_printer_id: string | null;
    is_coperto: boolean;
    categories: { name: string } | null;
    menu_item_ingredients: {
      ingredient_id: string;
      ingredients: { name: string } | null;
    }[];
  } | null;
  order_item_modifiers: {
    ingredient_id: string | null;
    name: string;
    price_adjustment: number;
    is_removal: boolean;
  }[];
};

/**
 * Load the print context for an order. When orderItemIds is given, only those
 * lines are included (production slips for the round just fired); omitted,
 * the whole order is included (receipts, reprints).
 */
export async function loadOrderPrintContext(
  orderId: string,
  orderItemIds?: string[],
): Promise<OrderPrintContext | null> {
  const sb = getSupabase();

  const { data: order, error: orderError } = await sb
    .from("orders")
    .select("*, tables(name), app_users(name)")
    .eq("id", orderId)
    .maybeSingle<OrderRow>();
  if (orderError) throw new Error(orderError.message);
  if (!order) return null;

  let itemQuery = sb
    .from("order_items")
    .select(
      "quantity, unit_price, notes, fraction_of, custom_name, menu_item_id, menu_items(name, codice, target_printer_id, is_coperto, categories(name), menu_item_ingredients(ingredient_id, ingredients(name))), order_item_modifiers(ingredient_id, name, price_adjustment, is_removal)",
    )
    .eq("order_id", orderId)
    .order("created_at");
  if (orderItemIds && orderItemIds.length > 0) {
    itemQuery = itemQuery.in("id", orderItemIds);
  }
  const { data: itemRows, error: itemsError } =
    await itemQuery.returns<ItemRow[]>();
  if (itemsError) throw new Error(itemsError.message);

  // draft beers print "Piccola"/"Media", worked out from the sibling sizes
  let sizes = new Map<string, DrinkSize>();
  if (itemRows.some((i) => i.menu_items?.categories?.name?.trim().toLowerCase() === DRAFT_BEER_CATEGORY)) {
    const { data: beers, error: beersError } = await sb
      .from("menu_items")
      .select("name, codice, categories!inner(name)")
      .ilike("categories.name", DRAFT_BEER_CATEGORY)
      .returns<{ name: string; codice: string | null }[]>();
    if (beersError) throw new Error(beersError.message);
    sizes = beerSizes(beers ?? []);
  }

  const [
    { data: printers, error: printersError },
    { data: templates, error: templatesError },
    settingsResult,
  ] = await Promise.all([
    sb.from("printers").select("*"),
    sb.from("print_templates").select("*"),
    sb.from("restaurant_settings").select("*").single(),
  ]);
  if (printersError) throw new Error(printersError.message);
  if (templatesError) throw new Error(templatesError.message);
  if (settingsResult.error) throw new Error(settingsResult.error.message);

  const { tables, app_users, ...orderFields } = order;
  return {
    order: orderFields,
    items: itemRows.map((i) => ({
      quantity: i.quantity,
      unit_price: i.unit_price,
      notes: i.notes,
      // per-line variations snapshotted at order time (Bufala, No Basilico)
      modifiers: i.order_item_modifiers ?? [],
      // fractional shares of a split item print as "Tiramisù (1/3)"
      // a "Fuori menù" line prints its own name, flagged so the cook knows
      // it is not a dish off the card
      name:
        (i.custom_name
          ? `FUORI MENÙ ${i.custom_name}`
          : i.menu_items
            ? printName(
                i.menu_items.name,
                i.menu_items.categories?.name,
                sizes.get(i.menu_items.name),
              )
            : "Item") +
        (i.fraction_of ? ` (1/${i.fraction_of})` : ""),
      target_printer_id: i.menu_items?.target_printer_id ?? null,
      menuItemId: i.menu_item_id,
      codice: i.custom_name ? null : (i.menu_items?.codice ?? null),
      isCoperto: !i.custom_name && (i.menu_items?.is_coperto ?? false),
      // pizzeria slips list what goes on the pizza (route-order pizzaLine);
      // a "Fuori menù" line has no recipe of its own
      category: i.custom_name ? null : (i.menu_items?.categories?.name ?? null),
      dishName: i.custom_name ? null : (i.menu_items?.name ?? null),
      fractionOf: i.fraction_of,
      recipe: i.custom_name
        ? []
        : (i.menu_items?.menu_item_ingredients ?? []).flatMap((r) =>
            r.ingredients ? [{ id: r.ingredient_id, name: r.ingredients.name }] : [],
          ),
    })),
    printers,
    templates,
    settings: settingsResult.data,
    meta: {
      ticketNumber: order.ticket_number,
      tableName: tables?.name ?? null,
      subtable: order.subtable,
      customerName: order.customer_name,
      serverName: app_users?.name ?? null,
      openedAt: new Date().toISOString(), // slips/receipts show firing time
      covers: order.covers,
      pickupAt: order.pickup_at,
    },
  };
}
