import { describe, expect, it } from "vitest";
import type { Order, Printer, RestaurantSettings } from "@/lib/database.types";
import {
  buildCassaPayload,
  buildProductionPayloads,
  cassaLines,
  type RoutableItem,
} from "./route-order";
import type { CassaTicket, ProductionTicket, TicketMeta } from "./types";

const printer = (id: string, type: string) =>
  ({
    id,
    is_active: true,
    printer_type: type,
    comanda_template_id: null,
    conto_template_id: null,
  }) as unknown as Printer;

const company = {} as RestaurantSettings;
const meta = {} as TicketMeta;
const order = { subtotal: 10, tax_rate: 0.1, tax: 0.91, total: 10 } as Order;

const item: RoutableItem = {
  quantity: 1,
  unit_price: 10,
  notes: "Ben cotta, senza sale - taglio bimbo",
  modifiers: [
    { name: "Bufala", price_adjustment: 2, is_removal: false },
    { name: "Basilico", price_adjustment: 0, is_removal: true },
  ],
  name: "Margherita",
  target_printer_id: "k",
};

describe("notes on print", () => {
  it("comanda carries variations and every note", () => {
    const [p] = buildProductionPayloads(
      [item],
      [printer("k", "CUCINA")],
      [],
      company,
      meta,
    );
    expect((p.ticket as ProductionTicket).lines[0].modifiers).toEqual([
      "+ Bufala",
      "- Basilico",
      "Ben cotta",
      "senza sale - taglio bimbo",
    ]);
  });

  it("conto prints the ordered ingredients, no variations, no notes", () => {
    const p = buildCassaPayload(
      order,
      [{ ...item, recipe: [{ id: "p", name: "Pomodoro" }, { id: "m", name: "Mozzarella" }, { id: "b", name: "Basilico" }] }],
      [printer("c", "CASSA")],
      [],
      company,
      meta,
      "PRECONTO",
    );
    const line = (p!.ticket as CassaTicket).lines[0];
    expect(line.modifiers).toEqual([]);
    expect(line.ingredients).toEqual(["Pomodoro, Mozzarella, Bufala"]);
  });
});

describe("conto grouping", () => {
  const plain = (over: Partial<RoutableItem> = {}): RoutableItem => ({
    quantity: 1,
    unit_price: 3.5,
    notes: null,
    modifiers: [],
    name: "COCA COLA PICCOLA",
    target_printer_id: null,
    menuItemId: "coca",
    ...over,
  });

  it("same item, same ingredients → one row, quantities and totals summed", () => {
    const lines = cassaLines([plain(), plain({ quantity: 2, notes: "con ghiaccio" }), plain()]);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ quantity: 4, unitPrice: 3.5, lineTotal: 14 });
    expect(lines[0].ingredients).toBeUndefined();
  });

  it("a varied dish, or a different price, stays its own row", () => {
    const recipe = [{ id: "p", name: "Pomodoro" }, { id: "m", name: "Mozzarella" }];
    const pizza = (over: Partial<RoutableItem> = {}) =>
      plain({ name: "Margherita", menuItemId: "marg", unit_price: 6, recipe, ...over });
    const noMozz = { ingredient_id: "m", name: "Mozzarella", price_adjustment: 0, is_removal: true };
    const lines = cassaLines([
      pizza(),
      pizza({ modifiers: [noMozz] }),
      pizza(),
      pizza({ modifiers: [noMozz] }),
      pizza({ unit_price: 5 }),
    ]);
    expect(lines.map((l) => [l.quantity, l.ingredients?.[0] ?? null, l.unitPrice])).toEqual([
      [2, null, 6],
      [2, "Pomodoro", 6],
      [1, null, 5],
    ]);
  });
});

describe("conto order", () => {
  const printers = [
    { id: "k", name: "Cucina", printer_type: "CUCINA" },
    { id: "z", name: "Pizzeria", printer_type: "CUCINA" },
    { id: "b", name: "Bar", printer_type: "BAR" },
  ] as unknown as Printer[];
  const line = (name: string, over: Partial<RoutableItem> = {}): RoutableItem => ({
    quantity: 1, unit_price: 1, notes: null, modifiers: [], name, dishName: name,
    target_printer_id: null, menuItemId: name, ...over,
  });

  it("coperti, pizzeria, cucina, birre, bevande, caffè, dolci, liquori, grappe, long drinks, altro — A→Z inside", () => {
    const lines = cassaLines(
      [
        line("Servizio"),
        line("Mojito", { category: "Long drinks", target_printer_id: "b" }),
        line("Grappa barricata", { category: "Grappe", target_printer_id: "b" }),
        line("Amaro del Capo", { category: "Liquori e amari", target_printer_id: "b" }),
        line("Tiramisù", { category: "Dolci", target_printer_id: "k" }),
        line("Crema caffè", { category: "Dolci", target_printer_id: "k" }),
        line("Caffè espresso", { category: "Dolci", target_printer_id: "k" }),
        line("COCA COLA PICCOLA", { category: "Bibite", target_printer_id: "b" }),
        line("Spaten Media", { category: "Birre alla spina", target_printer_id: "b" }),
        line("Corona", { category: "Birre in bottiglia", target_printer_id: "b" }),
        line("Toast Normale", { category: "Toast", target_printer_id: "k" }),
        line("Margherita", { category: "Pizze", target_printer_id: "z" }),
        line("Diavola", { category: "Pizze", target_printer_id: "z" }),
        line("Coperto", { category: "Servizio", isCoperto: true }),
      ],
      printers,
    );
    expect(lines.map((l) => l.name)).toEqual([
      "Coperto",
      "Diavola",
      "Margherita",
      "Toast Normale",
      "Corona",
      "Spaten Media",
      "COCA COLA PICCOLA",
      "Caffè espresso",
      "Crema caffè",
      "Tiramisù",
      "Amaro del Capo",
      "Grappa barricata",
      "Mojito",
      "Servizio",
    ]);
  });
});
