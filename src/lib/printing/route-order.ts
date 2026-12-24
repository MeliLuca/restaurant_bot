// Order → printer routing (pure, no I/O): splits one order's lines into
// per-destination payloads. Production slips go wherever the items'
// target_printer_id points; the CASSA receipt always carries the whole order.

import type {
  Order,
  Printer,
  PrintTemplateRow,
  RestaurantSettings,
} from "@/lib/database.types";
import { abundant, portionRows } from "@/lib/pos/portions";
import type {
  CassaTicket,
  PrintPayload,
  ProductionTicket,
  TicketLine,
  TicketMeta,
} from "./types";
import type { ContoVariant } from "./template";
import { resolveTemplate } from "./template";

// One structured modifier on an order line (order_item_modifiers snapshot).
export interface RoutableModifier {
  ingredient_id?: string | null;
  name: string;
  price_adjustment: number;
  is_removal: boolean;
}

// One order_items row joined with its menu item — the routing input shape.
export interface RoutableItem {
  quantity: number;
  unit_price: number;
  notes: string | null;
  modifiers: RoutableModifier[];
  name: string;
  target_printer_id: string | null;
  /** The menu item ordered (conto: same item + same ingredients → one row) */
  menuItemId?: string | null;
  /** The menu item's codice: the conto groups lines by it (user request
   * 2026-12-11), falling back to the menu item */
  codice?: string | null;
  /** The coperto product (conto: printed first) */
  isCoperto?: boolean;
  /** Menu category ("Pizze"); null for a "Fuori menù" line */
  category?: string | null;
  /** The menu item's own name, without the "(1/3)" fraction suffix */
  dishName?: string | null;
  fractionOf?: number | null;
  /** The dish's own ingredients (menu_item_ingredients) */
  recipe?: { id: string; name: string }[];
}

export type SlipSection = "PIZZE" | "BRUSCHETTE" | "INSALATE";
export interface CompactLine {
  name: string;
  ingredients: string[];
  modifiers: string[];
  section: SlipSection;
}

// Pizzeria slips (user request 2026-12-10, live pilot): a pizza prints "BASE"
// and then only the ingredients to put on it — variations folded in. Dishes
// without the full base print "* BIANCA *" (no pomodoro) or "* ROSSA *" (no
// mozzarella) instead. The margherita ("Pomodoro, mozzarella") is BASE.
const PIZZA_CATEGORIES = new Set(["pizze", "bruschette"]);
const BASE_INGREDIENTS = ["pomodoro", "mozzarella"];

const norm = (s: string) => s.trim().toLowerCase();

const sameIngredient = (m: RoutableModifier, r: { id: string | null; name: string }) =>
  (!!m.ingredient_id && m.ingredient_id === r.id) || norm(m.name) === norm(r.name);

interface DishIngredient {
  id: string | null;
  name: string;
  /** From the dish's own recipe, not added to it */
  own: boolean;
  /** Twice on the dish: added twice, or added to a dish that has it already */
  double: boolean;
}

/** What goes on the dish in the end, each ingredient once: the recipe minus
 * the removals, then the additions in the order they were chosen. */
function finalIngredients(item: RoutableItem): DishIngredient[] {
  const removals = item.modifiers.filter((m) => m.is_removal);
  const out: DishIngredient[] = [];
  for (const r of item.recipe ?? []) {
    if (removals.some((m) => sameIngredient(m, r))) continue;
    if (out.some((x) => x.id === r.id || norm(x.name) === norm(r.name))) continue;
    out.push({ ...r, own: true, double: false });
  }
  for (const m of item.modifiers) {
    if (m.is_removal) continue;
    const there = out.find((x) => sameIngredient(m, x));
    if (there) there.double = true;
    else out.push({ id: m.ingredient_id ?? null, name: m.name, own: false, double: false });
  }
  return out;
}

/** "abbondante radicchio" when it is there twice */
const printedName = (i: DishIngredient) => (i.double ? abundant(i.name) : i.name);

/** Where an ingredient appears in the dish name ("Base, speck saurius, noci"),
 * so the list follows the menu's order; unmatched ones go last. */
function namePosition(dishName: string, ingredient: string): number {
  const tokens = dishName.split(",").map(norm);
  const ing = norm(ingredient);
  const words = ing.split(/\s+/).filter((w) => w.length > 3);
  let i = tokens.findIndex((t) => t === ing);
  if (i < 0) i = tokens.findIndex((t) => t.includes(ing) || ing.includes(t));
  if (i < 0) i = tokens.findIndex((t) => words.some((w) => t.includes(w)));
  return i < 0 ? Number.MAX_SAFE_INTEGER : i;
}

/** A removal that matches nothing in the recipe must still reach the cook
 * explicitly; the others show as an ingredient less on the row. */
const unmatchedRemovals = (item: RoutableItem) =>
  item.modifiers
    .filter((m) => m.is_removal && !(item.recipe ?? []).some((r) => sameIngredient(m, r)))
    .map((m) => `NO ${m.name}`);

/** The pizza layout of a slip line, or null to keep the standard layout */
export function pizzaLine(
  item: RoutableItem,
): CompactLine | null {
  if (!item.category || !PIZZA_CATEGORIES.has(norm(item.category))) return null;
  if (!item.dishName || !item.recipe || item.recipe.length === 0) return null;

  const recipe = item.recipe;
  const final = finalIngredients(item);

  // Head of the line: "Base, …" dishes and the margherita (whole recipe IS the
  // base) → BASE; mozzarella without pomodoro → * BIANCA *; pomodoro without
  // mozzarella → * ROSSA *. The head's own ingredients aren't listed again.
  // A removed head ingredient ("no pomodoro" on a BASE pizza) changes the head:
  // BASE → * BIANCA *, no mozzarella → * ROSSA *. The removal itself is then
  // implied by the label, so it isn't repeated as a "NO …" row.
  // An added one changes it too (2026-12-23): bianca + pomodoro → BASE, rossa +
  // mozzarella → BASE. The label then stands for the addition, which isn't
  // listed again, unless there is more of it than the label says: a second
  // portion, or the pantry's own "abbondante pomodoro", stays listed.
  const baseLike =
    /^\s*base\b/i.test(item.dishName) ||
    (BASE_INGREDIENTS.every((n) => recipe.some((r) => norm(r.name) === n)) &&
      recipe.every((r) => BASE_INGREDIENTS.includes(norm(r.name))));
  const own = (n: string) => final.some((i) => i.own && norm(i.name) === n);
  const has = (n: string) => final.some((i) => norm(i.name) === n || norm(i.name) === abundant(n));
  const completed = BASE_INGREDIENTS.some((n) => has(n) && !own(n));
  const head: { label: string; covers: string[] } | null =
    (baseLike || completed) && BASE_INGREDIENTS.every(has)
      ? { label: "BASE", covers: BASE_INGREDIENTS }
      : has("mozzarella") && !has("pomodoro")
        ? { label: "* BIANCA *", covers: ["mozzarella"] }
        : has("pomodoro") && !has("mozzarella")
          ? { label: "* ROSSA *", covers: ["pomodoro"] }
          : null;
  const listed = final.filter((i) => i.double || !head?.covers.includes(norm(i.name)));
  const ingredients = [
    ...listed
      .filter((i) => i.own)
      .sort((a, b) => namePosition(item.dishName!, a.name) - namePosition(item.dishName!, b.name)),
    ...listed.filter((i) => !i.own),
  ].map(printedName);
  const modifiers = [...unmatchedRemovals(item), ...parseModifiers(item.notes)];
  const fraction = item.fractionOf ? ` (1/${item.fractionOf})` : "";
  const section = norm(item.category) === "bruschette" ? "BRUSCHETTE" : "PIZZE";
  if (head) return { name: `${head.label}${fraction}`, ingredients, modifiers, section };
  // no head: the first ingredient heads the line, the rest follow
  if (ingredients.length === 0) return null;
  const [first, ...rest] = ingredients;
  return { name: `${first}${fraction}`, ingredients: rest, modifiers, section };
}

// Compact slips (user request 2026-12-18): only the "Insalatona base" prints
// like a pizza — head INSALATA, then EVERY final ingredient (misticanza too),
// recipe order, additions last. "Insalata di pollo" keeps the standard layout.
const INSALATONA = "insalatona base";

function saladLine(item: RoutableItem): CompactLine | null {
  if (!item.dishName || norm(item.dishName) !== INSALATONA) return null;
  const ingredients = finalIngredients(item).map(printedName);
  const modifiers = [...unmatchedRemovals(item), ...parseModifiers(item.notes)];
  const fraction = item.fractionOf ? ` (1/${item.fractionOf})` : "";
  return { name: `INSALATA${fraction}`, ingredients, modifiers, section: "INSALATE" };
}

/** A slip line printed compact (head + ingredients on one row, under a
 * section title), or null to keep the standard layout */
export function compactLine(item: RoutableItem): CompactLine | null {
  return pizzaLine(item) ?? saladLine(item);
}

// order_items.notes holds comma-separated modifiers ("NO BASILICO, ben cotta")
export function parseModifiers(notes: string | null): string[] {
  if (!notes) return [];
  return notes
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
}

// "+ Bufala" / "- Basilico". The sign comes from is_removal, not from the
// amount: a free addition and a removal are both worth 0, and a cook reading a
// bare "Mozzarella" cannot tell which one was meant.
function modifierLabel(m: RoutableModifier): string {
  return `${m.is_removal ? "-" : "+"} ${m.name}`;
}

/** The variations as signed rows, an ingredient added twice on one */
const variationRows = (item: RoutableItem): string[] =>
  portionRows(item.modifiers).map(({ mod, name }) => modifierLabel({ ...mod, name }));

/** Structured modifiers first, then free-text notes — one print row each */
function itemModifiers(item: RoutableItem): string[] {
  return [...variationRows(item), ...parseModifiers(item.notes)];
}

// A varied dish's ingredient list on the conto (user request 2026-12-11):
// lower case, each word capitalised — "Base, Speck di Sauris". Small Italian
// connectors stay lower case after the first word, an elided article keeps
// its letter small ("Petto d'Oca"), a unit after a figure stays "1Lt".
// Plain lines print their print_name as written, never through this.
const SMALL_WORDS = new Set(["di", "e", "ed", "con", "a", "al", "alla", "alle", "ai", "da", "del", "della", "dei", "delle", "in", "il", "la", "lo", "le", "gli", "per", "su", "o"]);
export function titleCase(name: string): string {
  return name
    .toLocaleLowerCase("it")
    .split(" ")
    .map((w, i) => {
      if (i > 0 && SMALL_WORDS.has(w)) return w;
      const m = w.match(/^((?:[dl]|un|dell|dall|nell|all|sull)')(.*)$/);
      const [pre, rest] = m && i > 0 ? [m[1], m[2]] : ["", w];
      const cap = rest.replace(/^([^a-zà-öø-ÿ]*)([a-zà-öø-ÿ])/, (_, a: string, c: string) => a + c.toLocaleUpperCase("it"));
      return pre + cap.replace(/(\d)([a-zà-öø-ÿ])/g, (_, d: string, c: string) => d + c.toLocaleUpperCase("it"));
    })
    .join(" ");
}

/** What a varied line actually carries: the recipe minus removals, plus
 * additions — one comma-separated row. Null when the dish wasn't varied. */
function orderedIngredients(item: RoutableItem): string | null {
  if (item.modifiers.length === 0) return null;
  return finalIngredients(item).map(printedName).join(", ");
}

// Conto order (user request 2026-12-11): coperti, pizzeria, cucina, birre
// (spina, bottiglia, giraffe), bevande, caffè, dolci, liquori, grappe, long
// drinks, everything else; alphabetical inside each group. Pizzeria/cucina
// follow where the dish prints.
const CONTO_GROUP_BY_CATEGORY: Record<string, number> = {
  "birre alla spina": 3,
  "birre in bottiglia": 3,
  giraffe: 3,
  bibite: 4,
  dolci: 6,
  "liquori e amari": 7,
  grappe: 8,
  "long drinks": 9,
};
// only a varied line needs it: its name is a bare ingredient list
const CONTO_KIND_BY_CATEGORY: Record<string, string> = {
  pizze: "Pizza",
  bruschette: "Bruschetta",
};
export function contoGroup(item: RoutableItem, printers: Printer[] = []): number {
  if (item.isCoperto) return 0;
  if (/^\s*caff[eè](?![a-zà-ÿ])/i.test(item.dishName ?? item.name)) return 5;
  const byCategory = CONTO_GROUP_BY_CATEGORY[norm(item.category ?? "")];
  if (byCategory !== undefined) return byCategory;
  const printer = printers.find((p) => p.id === item.target_printer_id);
  if (printer && /pizz/i.test(printer.name)) return 1;
  if (printer?.printer_type === "CUCINA") return 2;
  return 10;
}

// The conto is for the guest (user request 2026-12-10): the same dish ordered
// with the same ingredients is ONE row with its quantity summed; a varied dish
// prints the ingredients it was ordered with, never the "+ / -" variations.
// No kitchen notes — they are for the cook (user decision, 2026-12-07).
// 2026-12-11: rows group by codice ("05" = "5"), a plain line prints the
// dish's print name exactly as written, a varied dish prints ONLY its full
// ingredient list ("Pizza …"/"Bruschetta …" in front) in place of the name.
export function cassaLines(items: RoutableItem[], printers: Printer[] = []): TicketLine[] {
  const rows = new Map<string, TicketLine & { group: number }>();
  for (const item of items) {
    // kind = pizze/bruschette: only their name is a bare ingredient list.
    // Every other category keeps its name and lists the variations under it.
    const kind = CONTO_KIND_BY_CATEGORY[norm(item.category ?? "")];
    const ingredients = kind ? orderedIngredients(item) : null;
    const variations = kind ? [] : variationRows(item);
    const fraction = item.fractionOf ? ` (1/${item.fractionOf})` : "";
    const name = ingredients
      ? (kind ? `${kind} ` : "") + titleCase(ingredients) + fraction
      : item.name;
    const code = (item.codice ?? "").trim();
    const codeKey = /^\d+$/.test(code) ? String(Number(code)) : code.toLowerCase();
    const dish = codeKey ? `codice:${codeKey}` : (item.menuItemId ?? "");
    const key = [dish, item.menuItemId ? fraction : name, item.unit_price, ingredients ?? "", variations.join(";")].join("|");
    // integer-cent math, same convention as lib/money.ts
    const cents = Math.round(item.unit_price * 100) * item.quantity;
    const row = rows.get(key);
    if (row) {
      row.quantity += item.quantity;
      row.lineTotal = (Math.round(row.lineTotal * 100) + cents) / 100;
      continue;
    }
    rows.set(key, {
      group: contoGroup(item, printers),
      quantity: item.quantity,
      name,
      modifiers: variations,
      unitPrice: item.unit_price,
      lineTotal: cents / 100,
    });
  }
  return Array.from(rows.values())
    .sort((a, b) => a.group - b.group || a.name.localeCompare(b.name, "it", { sensitivity: "base" }))
    .map((row) => {
      const { group, ...line } = row;
      void group;
      return line;
    });
}

/**
 * Group items by destination and build one production slip per printer.
 * Items with no target, or whose target is inactive, print nowhere — they
 * only ever appear on the receipt. A CASSA-typed target still gets a slip
 * (admin chose to route there) rendered with its COMANDA template.
 */
// Slip order (user request 2026-12-18): dishes without a section first, then
// PIZZE, BRUSCHETTE, INSALATE; inside each, plain before varied, then by head.
const SECTION_RANK: Record<string, number> = { PIZZE: 1, BRUSCHETTE: 2, INSALATE: 3 };
const HEAD_RANK: Record<string, number> = { BASE: 0, INSALATA: 0, "* BIANCA *": 1, "* ROSSA *": 2 };
const headRank = (name: string) => HEAD_RANK[name.replace(/ \(1\/\d+\)$/, "")] ?? 3;

/**
 * A production slip's lines (user request 2026-12-18): same printed row →
 * one row with the quantities summed (a pizza varied into another one's
 * recipe joins it); plain dishes before varied ones. `plain` skips the
 * compact layout (the "others" summary: names only).
 */
export function slipLines(
  items: RoutableItem[],
  opts: { plain?: boolean } = {},
): ProductionTicket["lines"] {
  const rows: Array<{ line: ProductionTicket["lines"][number]; varied: boolean; key: string; at: number }> = [];
  for (const i of items) {
    const compact = opts.plain ? null : compactLine(i);
    const line: ProductionTicket["lines"][number] = compact
      ? { quantity: i.quantity, ...compact }
      : { quantity: i.quantity, name: i.name, modifiers: itemModifiers(i) };
    const varied = i.modifiers.length > 0 || parseModifiers(i.notes).length > 0;
    const key = [line.section ?? "", line.name, (line.ingredients ?? []).join("\u0001"), line.modifiers.join("\u0001")].join("\u0002");
    const same = rows.find((r) => r.key === key);
    if (same) {
      same.line.quantity += i.quantity;
      same.varied &&= varied;
    } else rows.push({ line, varied, key, at: rows.length });
  }
  const rank = (r: (typeof rows)[number]) => [
    r.line.section ? SECTION_RANK[r.line.section] : 0,
    r.varied ? 1 : 0,
    r.line.section ? headRank(r.line.name) : 0,
    r.at,
  ];
  return rows
    .sort((a, b) => {
      const x = rank(a), y = rank(b);
      for (let k = 0; k < x.length; k++) if (x[k] !== y[k]) return x[k] - y[k];
      return 0;
    })
    .map((r) => r.line);
}

export function buildProductionPayloads(
  items: RoutableItem[],
  printers: Printer[],
  templates: PrintTemplateRow[],
  company: RestaurantSettings,
  meta: TicketMeta,
): PrintPayload[] {
  const active = new Map(
    printers.filter((p) => p.is_active).map((p) => [p.id, p]),
  );
  const groups = new Map<string, RoutableItem[]>();
  for (const item of items) {
    if (!item.target_printer_id || !active.has(item.target_printer_id)) {
      continue;
    }
    const group = groups.get(item.target_printer_id) ?? [];
    group.push(item);
    groups.set(item.target_printer_id, group);
  }

  // Food = CUCINA-type stations (pizzeria included); the bar is not food.
  const isFood = (p: Printer) => p.printer_type === "CUCINA";
  return Array.from(groups, ([printerId, group]) => {
    const printer = active.get(printerId)!;
    const others = isFood(printer)
      ? Array.from(groups)
          .filter(([id]) => id !== printerId && isFood(active.get(id)!))
          .map(([id, g]) => ({ station: active.get(id)!.name, lines: slipLines(g, { plain: true }) }))
      : [];
    const ticket: ProductionTicket = {
      kind: printer.printer_type === "BAR" ? "BAR" : "CUCINA",
      destination: printer.name,
      meta,
      company,
      // production slips show the variation, not its price — the kitchen only
      // needs WHAT to make. modifierLabel signs paid additions/removals
      // (+ Bufala / - Acciughe); the renderer uppercases + asterisks them.
      lines: slipLines(group),
      ...(others.length ? { others } : {}),
    };
    return { printer, ticket, template: resolveTemplate(printer, "COMANDA", templates) };
  });
}

/**
 * The full customer receipt, bound to the first active CASSA printer.
 * Returns null when no CASSA printer is configured. `variant` marks the
 * non-fiscal variants (pre-conto, partial payment).
 */
export function buildCassaPayload(
  order: Order,
  items: RoutableItem[],
  printers: Printer[],
  templates: PrintTemplateRow[],
  company: RestaurantSettings,
  meta: TicketMeta,
  variant: ContoVariant = "CONTO",
): PrintPayload | null {
  const cassa = printers.find(
    (p) => p.is_active && p.printer_type === "CASSA",
  );
  if (!cassa) return null;

  const ticket: CassaTicket = {
    kind: "CASSA",
    meta,
    company,
    variant,
    lines: cassaLines(items, printers),
    subtotal: order.subtotal,
    taxRate: order.tax_rate,
    tax: order.tax,
    total: order.total,
  };
  return { printer: cassa, ticket, template: resolveTemplate(cassa, "CONTO", templates) };
}
