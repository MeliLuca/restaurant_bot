import { describe, expect, it } from "vitest";
import type { Order, Printer, RestaurantSettings } from "@/lib/database.types";
import {
  buildCassaPayload,
  buildProductionPayloads,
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

  it("conto keeps variations but drops the notes", () => {
    const p = buildCassaPayload(
      order,
      [item],
      [printer("c", "CASSA")],
      [],
      company,
      meta,
      "PRECONTO",
    );
    expect((p!.ticket as CassaTicket).lines[0].modifiers).toEqual([
      "+ Bufala (+€2,00)",
      "- Basilico",
    ]);
  });
});
