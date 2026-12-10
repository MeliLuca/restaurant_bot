import { describe, expect, it } from "vitest";
import { draftToTicketLines, type DraftLine } from "./ticket";
import { proposal } from "@/lib/custom-dish/proposal-fixture";

const custom = (mode: "variation" | "custom", price = 10.5): DraftLine => ({
  key: "c0",
  kind: "custom",
  proposal: proposal(),
  quantity: 1,
  mode,
  price,
});

describe("draftToTicketLines — su misura snapshot", () => {
  const placeholders = { "c-pizze": "m-ph" };

  it("a variation-mode line carries the snapshot", () => {
    const [line] = draftToTicketLines([custom("variation")], placeholders, "search");
    expect(line.menuItemId).toBe("m-bc");
    expect(line.customSpec?.mode).toBe("variation");
    expect(line.customSpec?.origin).toBe("search");
  });

  it("a Fuori menù line carries it, with the waiter's price kept apart", () => {
    const [line] = draftToTicketLines([custom("custom", 12)], placeholders, "ai");
    expect(line.menuItemId).toBe("m-ph");
    expect(line.unitPrice).toBe(12);
    expect(line.customSpec?.mode).toBe("custom");
    expect(line.customSpec?.origin).toBe("ai");
    expect(line.customSpec?.proposedPrice).toBe(10.5);
  });

  it("a plain menu line has no snapshot", () => {
    const menu: DraftLine = {
      key: "m0",
      kind: "menu",
      quantity: 1,
      line: {} as never,
      choice: {
        menuItemId: "m-x",
        name: "Margherita",
        ingredients: null,
        basePrice: 6,
        modifiers: [],
        notes: [],
      } as never,
    };
    const [line] = draftToTicketLines([menu], placeholders, "search");
    expect(line.customSpec).toBeUndefined();
  });
});
