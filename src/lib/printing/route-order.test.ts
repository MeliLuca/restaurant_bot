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
      [{ ...item, category: "Pizze", recipe: [{ id: "p", name: "Pomodoro" }, { id: "m", name: "Mozzarella" }, { id: "b", name: "Basilico" }] }],
      [printer("c", "CASSA")],
      [],
      company,
      meta,
      "PRECONTO",
    );
    const line = (p!.ticket as CassaTicket).lines[0];
    expect(line.modifiers).toEqual([]);
    // only the full ingredient list, never the dish name + ingredients
    expect(line.name).toBe("Pizza Pomodoro, Mozzarella, Bufala");
    expect(line.ingredients).toBeUndefined();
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
      plain({ name: "Margherita", menuItemId: "marg", category: "Pizze", unit_price: 6, recipe, ...over });
    const noMozz = { ingredient_id: "m", name: "Mozzarella", price_adjustment: 0, is_removal: true };
    const lines = cassaLines([
      pizza(),
      pizza({ modifiers: [noMozz] }),
      pizza(),
      pizza({ modifiers: [noMozz] }),
      pizza({ unit_price: 5 }),
    ]);
    expect(lines.map((l) => [l.quantity, l.name, l.unitPrice])).toEqual([
      [2, "Margherita", 6],
      [1, "Margherita", 5],
      [2, "Pizza Pomodoro", 6],
    ]);
  });

  it("groups by codice; same name with another codice stays apart", () => {
    const lines = cassaLines([
      plain({ name: "Base, salamino piccante", menuItemId: "a", codice: "1204", unit_price: 9 }),
      plain({ name: "Base, salamino piccante", menuItemId: "b", codice: "01204", unit_price: 9 }),
      plain({ name: "Base, salamino piccante", menuItemId: "c", codice: "204", unit_price: 7.5 }),
    ]);
    expect(lines.map((l) => [l.quantity, l.unitPrice])).toEqual([[2, 9], [1, 7.5]]);
  });

  it("prints the print name as written; only a varied line gets Pizza/Bruschetta", () => {
    const lines = cassaLines([
      plain({ name: "Base, salamino piccante", menuItemId: "a", category: "Pizze", unit_price: 9 }),
      plain({ name: "Base, salamino piccante", menuItemId: "c", category: "Bruschette", unit_price: 7.5 }),
      plain({
        name: "Margherita", menuItemId: "m", category: "Pizze", unit_price: 6,
        recipe: [{ id: "p", name: "pomodoro" }, { id: "m", name: "mozzarella" }],
        modifiers: [{ name: "funghi", price_adjustment: 0, is_removal: false }],
      }),
    ]);
    expect(lines.map((l) => l.name)).toEqual([
      "Base, salamino piccante",
      "Base, salamino piccante",
      "Pizza Pomodoro, Mozzarella, Funghi",
    ]);
  });
});

describe("conto: varied non-pizza dish", () => {
  it("fritto keeps its name, variations listed under it", () => {
    const lines = cassaLines([
      {
        quantity: 1, unit_price: 5, notes: "ben cotto", name: "Patatine", menuItemId: "f",
        category: "Fritti", target_printer_id: null,
        modifiers: [{ name: "Salsa rosa", price_adjustment: 0.5, is_removal: false }],
      },
    ]);
    expect(lines[0].name).toBe("Patatine");
    expect(lines[0].modifiers).toEqual(["+ Salsa rosa"]);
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

describe("2026-12-11 requests", () => {
  it("varied conto lines: lower case, each word capitalised", async () => {
    const { titleCase } = await import("./route-order");
    expect(titleCase("COCA COLA PICCOLA")).toBe("Coca Cola Piccola");
    expect(titleCase("Base, speck di Sauris, NOCI")).toBe("Base, Speck di Sauris, Noci");
    expect(titleCase("Leffe Rossa 1Lt")).toBe("Leffe Rossa 1Lt");
    expect(titleCase("Mozzarella, misticanza, petto d'oca")).toBe("Mozzarella, Misticanza, Petto d'Oca");
    expect(titleCase("Tiramisù (1/3)")).toBe("Tiramisù (1/3)");
    expect(titleCase("Acqua Frizzante")).toBe("Acqua Frizzante");
  });

  it("pizza and bruschetta slip lines carry their section", async () => {
    const { pizzaLine } = await import("./route-order");
    const base = { quantity: 1, unit_price: 10, notes: null, modifiers: [], target_printer_id: null };
    const recipe = [{ id: "p", name: "pomodoro" }, { id: "m", name: "mozzarella" }, { id: "s", name: "salsiccia" }];
    expect(pizzaLine({ ...base, name: "Base, salsiccia", dishName: "Base, salsiccia", category: "Pizze", recipe })?.section).toBe("PIZZE");
    expect(pizzaLine({ ...base, name: "Base, salsiccia", dishName: "Base, salsiccia", category: "Bruschette", recipe })?.section).toBe("BRUSCHETTE");
  });
});

describe("removed head ingredient changes the pizza head (2026-12-16)", () => {
  const base = { quantity: 1, unit_price: 10, notes: null, target_printer_id: null };
  const recipe = [{ id: "p", name: "pomodoro" }, { id: "m", name: "mozzarella" }, { id: "s", name: "salsiccia" }];
  const mod = (id: string, name: string) => ({ name, ingredient_id: id, is_removal: true, price_adjustment: 0 }) as RoutableItem["modifiers"][number];

  it("no pomodoro → BIANCA, no 'NO pomodoro' row", async () => {
    const { pizzaLine } = await import("./route-order");
    const l = pizzaLine({ ...base, name: "Base, salsiccia", dishName: "Base, salsiccia", category: "Pizze", recipe, modifiers: [mod("p", "pomodoro")] });
    expect(l?.name).toBe("* BIANCA *");
    expect(l?.ingredients).toEqual(["salsiccia"]);
    expect(l?.modifiers).toEqual([]);
  });

  it("no mozzarella → ROSSA", async () => {
    const { pizzaLine } = await import("./route-order");
    const l = pizzaLine({ ...base, name: "Base, salsiccia", dishName: "Base, salsiccia", category: "Pizze", recipe, modifiers: [mod("m", "mozzarella")] });
    expect(l?.name).toBe("* ROSSA *");
    expect(l?.modifiers).toEqual([]);
  });
});

describe("added base ingredient changes the pizza head (2026-12-23)", () => {
  const recipe = (...names: string[]) => names.map((n) => ({ id: n, name: n }));
  const add = (name: string) => ({ name, ingredient_id: name, is_removal: false, price_adjustment: 1 });
  const rm = (name: string) => ({ name, ingredient_id: name, is_removal: true, price_adjustment: 0 });
  const line = async (dishName: string, rec: string[], modifiers: RoutableItem["modifiers"], over: Partial<RoutableItem> = {}) => {
    const { pizzaLine } = await import("./route-order");
    const l = pizzaLine({
      quantity: 1, unit_price: 10, notes: null, target_printer_id: null,
      name: dishName, dishName, category: "Pizze", recipe: recipe(...rec), modifiers, ...over,
    });
    return l && [l.name, l.ingredients, l.modifiers];
  };
  const bianca = ["Mozzarella, radicchio, zucca, gorgonzola", ["mozzarella", "radicchio", "zucca", "gorgonzola"]] as const;

  it("bianca + pomodoro → BASE, pomodoro not listed again", async () => {
    expect(await line(bianca[0], [...bianca[1]], [add("pomodoro")])).toEqual(["BASE", ["radicchio", "zucca", "gorgonzola"], []]);
    expect(await line(bianca[0], [...bianca[1]], [add("pomodoro")], { fractionOf: 2 })).toEqual(["BASE (1/2)", ["radicchio", "zucca", "gorgonzola"], []]);
  });

  it("bianca + pomodoro + another addition: only pomodoro goes into the head", async () => {
    expect(await line("Mozzarella, brie", ["mozzarella", "brie"], [add("pomodoro"), add("speck")])).toEqual(["BASE", ["brie", "speck"], []]);
  });

  it("both base ingredients in the recipe → BASE, whatever the dish is called (Patatosa, Romana)", async () => {
    const rec = ["mozzarella", "pomodoro", "patate"];
    expect(await line("Patatosa", rec, [])).toEqual(["BASE", ["patate"], []]);
    expect(await line("Patatosa", rec, [add("speck")])).toEqual(["BASE", ["patate", "speck"], []]);
    expect(await line("Patatosa", rec, [rm("pomodoro")])).toEqual(["* BIANCA *", ["patate"], []]);
    expect(await line("Romana", ["mozzarella", "pomodoro", "acciughe"], [])).toEqual(["BASE", ["acciughe"], []]);
  });

  it("rossa + mozzarella → BASE", async () => {
    expect(await line("Marinara", ["pomodoro", "aglio"], [add("mozzarella")])).toEqual(["BASE", ["aglio"], []]);
  });

  it("neither one in the recipe: the added one gives the head", async () => {
    const rec = ["stracciatella", "zucca"];
    expect(await line("Stracciatella, zucca", rec, [add("pomodoro")])).toEqual(["* ROSSA *", rec, []]);
    expect(await line("Stracciatella, zucca", rec, [add("mozzarella")])).toEqual(["* BIANCA *", rec, []]);
    expect(await line("Stracciatella, zucca", rec, [add("mozzarella"), add("pomodoro")])).toEqual(["BASE", rec, []]);
  });

  it("abbondante pomodoro is pomodoro too, but stays listed", async () => {
    expect(await line("Mozzarella, brie", ["mozzarella", "brie"], [add("abbondante pomodoro")])).toEqual(["BASE", ["brie", "abbondante pomodoro"], []]);
    // swapped on a BASE pizza: no "NO pomodoro" next to it
    expect(await line("Base, brie", ["pomodoro", "mozzarella", "brie"], [rm("pomodoro"), add("abbondante pomodoro")])).toEqual(["BASE", ["brie", "abbondante pomodoro"], []]);
  });

  it("other tomatoes are toppings: still BIANCA", async () => {
    for (const t of ["pomodorini", "pomodoro fresco", "pomodori secchi", "pomodoro e rucola"])
      expect(await line("Mozzarella, brie", ["mozzarella", "brie"], [add(t)])).toEqual(["* BIANCA *", ["brie", t], []]);
  });

  it("an extra of what the pizza already has is abbondante, once, in its place", async () => {
    expect(await line("Base, speck, brie", ["pomodoro", "mozzarella", "speck", "brie"], [add("speck")])).toEqual(["BASE", ["abbondante speck", "brie"], []]);
    expect(await line("Base, brie", ["pomodoro", "mozzarella", "brie"], [add("pomodoro")])).toEqual(["BASE", ["brie", "abbondante pomodoro"], []]);
    expect(await line("Mozzarella, brie", ["mozzarella", "brie"], [add("mozzarella")])).toEqual(["* BIANCA *", ["abbondante mozzarella", "brie"], []]);
    // as the picker names it: same ingredient, already called abbondante
    const extra = { ...add("speck"), name: "abbondante speck" };
    expect(await line("Base, speck, brie", ["pomodoro", "mozzarella", "speck", "brie"], [extra])).toEqual(["BASE", ["abbondante speck", "brie"], []]);
  });

  it("added twice → abbondante, once", async () => {
    expect(await line("Pomodoro, mozzarella", ["pomodoro", "mozzarella"], [add("radicchio"), add("noci"), add("radicchio")])).toEqual(["BASE", ["abbondante radicchio", "noci"], []]);
    // the head stands for one pomodoro, the second must still reach the pizzaiolo
    expect(await line("Mozzarella, brie", ["mozzarella", "brie"], [add("pomodoro"), add("pomodoro")])).toEqual(["BASE", ["brie", "abbondante pomodoro"], []]);
  });

  it("abbondante on the conto, on a salad and on a dish with the standard layout", async () => {
    const { compactLine } = await import("./route-order");
    const twice = [add("radicchio"), add("radicchio")];
    const dish = (over: Partial<RoutableItem>): RoutableItem => ({
      quantity: 1, unit_price: 10.6, notes: null, target_printer_id: "k", name: "x", modifiers: twice, ...over,
    });
    const pizza = dish({ dishName: "Pomodoro, mozzarella", category: "Pizze", recipe: recipe("pomodoro", "mozzarella") });
    expect(cassaLines([pizza])[0].name).toBe("Pizza Pomodoro, Mozzarella, Abbondante Radicchio");
    const own = dish({ dishName: "Base, speck", category: "Pizze", recipe: recipe("pomodoro", "mozzarella", "speck"), modifiers: [add("speck")] });
    expect(cassaLines([own])[0].name).toBe("Pizza Pomodoro, Mozzarella, Abbondante Speck");
    expect(cassaLines([dish({ name: "Burger", category: "Panini" })])[0].modifiers).toEqual(["+ abbondante radicchio"]);

    const salad = dish({ dishName: "Insalatona base", recipe: recipe("mais", "tonno"), modifiers: [add("tonno"), ...twice] });
    expect(compactLine(salad)?.ingredients).toEqual(["mais", "abbondante tonno", "abbondante radicchio"]);

    const [p] = buildProductionPayloads([dish({ name: "Burger" })], [printer("k", "CUCINA")], [], company, meta);
    expect((p.ticket as ProductionTicket).lines[0].modifiers).toEqual(["+ abbondante radicchio"]);
  });
});

describe("food slips show the rest of the round (2026-12-11)", () => {
  const named = (id: string, type: string, name: string) =>
    ({ ...printer(id, type), name }) as Printer;
  const printers = [
    named("pz", "CUCINA", "Pizzeria"),
    named("fr", "CUCINA", "Fritti e piatti unici"),
    named("bar", "BAR", "Bar"),
  ];
  const line = (name: string, target: string): RoutableItem => ({
    quantity: 1, unit_price: 5, notes: null, modifiers: [], name, target_printer_id: target,
  });
  const payloads = buildProductionPayloads(
    [line("Margherita", "pz"), line("Patatine fritte", "fr"), line("Coca", "bar")],
    printers, [], company, meta,
  );
  const ticket = (id: string) => payloads.find((p) => p.printer.id === id)!.ticket as ProductionTicket;

  it("lists the other food stations, never the bar", () => {
    expect(ticket("pz").others).toEqual([
      { station: "Fritti e piatti unici", lines: [{ quantity: 1, name: "Patatine fritte", modifiers: [] }] },
    ]);
    expect(ticket("fr").others?.map((o) => o.station)).toEqual(["Pizzeria"]);
  });

  it("leaves the bar slip alone", () => {
    expect(ticket("bar").others).toBeUndefined();
  });

  it("adds nothing when the round has one food station", () => {
    const only = buildProductionPayloads([line("Margherita", "pz")], printers, [], company, meta);
    expect((only[0].ticket as ProductionTicket).others).toBeUndefined();
  });
});

describe("compact slip lines (2026-12-18)", () => {
  const base = { quantity: 1, unit_price: 10, notes: null, modifiers: [], target_printer_id: null };
  const salad = ["carote", "mais", "misticanza", "pomodoro", "radicchio", "tonno"].map((n) => ({ id: n, name: n }));
  const rm = (name: string) => ({ name, ingredient_id: name, is_removal: true, price_adjustment: 0 });
  const add = (name: string) => ({ name, ingredient_id: name, is_removal: false, price_adjustment: 1.5 });
  const insalatona = (over: Partial<RoutableItem> = {}): RoutableItem => ({
    ...base, name: "Insalatona base", dishName: "Insalatona base", category: "Piatti Freddi", recipe: salad, ...over,
  });

  it("insalatona: head INSALATA, all ingredients in recipe order, additions last", async () => {
    const { compactLine } = await import("./route-order");
    expect(compactLine(insalatona({ modifiers: [rm("mais"), add("mozzarella")], notes: "senza sale" }))).toEqual({
      name: "INSALATA",
      ingredients: ["carote", "misticanza", "pomodoro", "radicchio", "tonno", "mozzarella"],
      modifiers: ["senza sale"],
      section: "INSALATE",
    });
  });

  it("insalatona: unmatched removal still prints NO", async () => {
    const { compactLine } = await import("./route-order");
    expect(compactLine(insalatona({ modifiers: [rm("olive")] }))?.modifiers).toEqual(["NO olive"]);
  });

  it("only Insalatona base", async () => {
    const { compactLine } = await import("./route-order");
    expect(compactLine(insalatona({ name: "Insalata di pollo", dishName: "Insalata di pollo" }))).toBeNull();
  });

  it("insalatona fraction", async () => {
    const { compactLine } = await import("./route-order");
    expect(compactLine(insalatona({ fractionOf: 2 }))?.name).toBe("INSALATA (1/2)");
  });

  it("pizza goes through pizzaLine", async () => {
    const { compactLine } = await import("./route-order");
    const recipe = [{ id: "p", name: "pomodoro" }, { id: "m", name: "mozzarella" }, { id: "s", name: "salsiccia" }];
    expect(compactLine({ ...base, name: "Base, salsiccia", dishName: "Base, salsiccia", category: "Pizze", recipe })).toEqual({
      name: "BASE", ingredients: ["salsiccia"], modifiers: [], section: "PIZZE",
    });
  });
});

describe("slip grouping and order (2026-12-18)", () => {
  const recipe = (...names: string[]) => names.map((n) => ({ id: n, name: n }));
  const it_ = (name: string, over: Partial<RoutableItem> = {}): RoutableItem => ({
    quantity: 1, unit_price: 10, notes: null, modifiers: [], name, target_printer_id: "k", ...over,
  });
  const pizza = (name: string, rec: string[], over: Partial<RoutableItem> = {}) =>
    it_(name, { dishName: name, category: "Pizze", recipe: recipe(...rec), ...over });
  const slip = (items: RoutableItem[], printers = [printer("k", "CUCINA")]) =>
    buildProductionPayloads(items, printers, [], company, meta).find((p) => p.printer.id === "k")!.ticket as ProductionTicket;
  const rows = (t: ProductionTicket) => t.lines.map((l) => [l.quantity, l.name, ...(l.modifiers.length ? [l.modifiers] : [])]);

  it("same dish, same variations → one row, quantities summed", () => {
    expect(rows(slip([it_("Tagliata"), it_("Tagliata", { quantity: 2 }), it_("Tagliata")]))).toEqual([[4, "Tagliata"]]);
  });

  it("different note stays apart, after the plain one", () => {
    expect(rows(slip([it_("Tagliata", { notes: "no rucola" }), it_("Tagliata")]))).toEqual([
      [1, "Tagliata"],
      [1, "Tagliata", ["no rucola"]],
    ]);
  });

  it("plain first, then varied", () => {
    const extra = { name: "Bacon", price_adjustment: 1, is_removal: false };
    expect(rows(slip([it_("Burger", { modifiers: [extra] }), it_("Tagliata")])).map((r) => r[1])).toEqual(["Tagliata", "Burger"]);
  });

  it("pizza grouped by result", () => {
    const t = slip([
      pizza("Base, salsiccia", ["pomodoro", "mozzarella", "salsiccia"]),
      pizza("Margherita", ["pomodoro", "mozzarella"], {
        modifiers: [{ ingredient_id: "salsiccia", name: "salsiccia", price_adjustment: 1, is_removal: false }],
      }),
    ]);
    expect(t.lines).toEqual([{ quantity: 2, name: "BASE", ingredients: ["salsiccia"], modifiers: [], section: "PIZZE" }]);
  });

  it("pizza head order within plain/varied", () => {
    const t = slip([
      pizza("Rossa, acciughe", ["pomodoro", "acciughe"]),
      pizza("Base, funghi", ["pomodoro", "mozzarella", "funghi"]),
      pizza("Bianca, patate", ["mozzarella", "patate"]),
    ]);
    expect(t.lines.map((l) => l.name)).toEqual(["BASE", "* BIANCA *", "* ROSSA *"]);
  });

  it("varied pizza after plain ones, whatever the head", () => {
    const t = slip([
      pizza("Base, funghi", ["pomodoro", "mozzarella", "funghi"], { notes: "ben cotta" }),
      pizza("Bianca, patate", ["mozzarella", "patate"]),
    ]);
    expect(t.lines.map((l) => l.name)).toEqual(["* BIANCA *", "BASE"]);
  });

  it("sections after plain dishes, PIZZE before BRUSCHETTE before INSALATE", () => {
    const t = slip([
      it_("Insalatona base", { dishName: "Insalatona base", category: "Piatti Freddi", recipe: recipe("misticanza") }),
      it_("Base, rucola", { dishName: "Base, rucola", category: "Bruschette", recipe: recipe("pomodoro", "mozzarella", "rucola") }),
      pizza("Base, funghi", ["pomodoro", "mozzarella", "funghi"]),
      it_("Tagliata"),
    ]);
    expect(t.lines.map((l) => l.section ?? "-")).toEqual(["-", "PIZZE", "BRUSCHETTE", "INSALATE"]);
  });

  it("fraction stays apart", () => {
    const t = slip([
      pizza("Base, funghi", ["pomodoro", "mozzarella", "funghi"], { fractionOf: 2 }),
      pizza("Base, funghi", ["pomodoro", "mozzarella", "funghi"]),
    ]);
    expect(t.lines.map((l) => l.name)).toEqual(["BASE (1/2)", "BASE"]);
  });

  it("others grouped, names only", () => {
    const t = slip(
      [it_("Tagliata"), it_("Patatine", { target_printer_id: "f" }), it_("Patatine", { target_printer_id: "f" })],
      [printer("k", "CUCINA"), printer("f", "CUCINA")],
    );
    expect(t.others?.[0].lines).toEqual([{ quantity: 2, name: "Patatine", modifiers: [] }]);
  });
});
