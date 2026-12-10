import { beforeEach, describe, expect, it } from "vitest";
import { useTicketStore, type SelectedModifier } from "./ticket-store";
import { buildCustomSpec } from "@/lib/custom-dish/spec";
import { proposal } from "@/lib/custom-dish/proposal-fixture";

const initial = useTicketStore.getState();
const base = { id: "m-bc", name: "Burrata e crudo", price: 9 };
const pist: SelectedModifier = {
  ingredientId: "pist", name: "Pistacchio", priceAdjustment: 1.5, isRemoval: false,
};

describe("ticket merging with su misura lines", () => {
  beforeEach(() => useTicketStore.setState(initial, true));

  it("a later tap never bumps a su misura line", () => {
    const s = useTicketStore.getState();
    s.addLines([{
      menuItemId: base.id, name: base.name, unitPrice: base.price, quantity: 1,
      modifiers: [pist], customSpec: buildCustomSpec(proposal(), "variation", "search"),
    }]);
    useTicketStore.getState().addItem(base, [pist]);
    const lines = useTicketStore.getState().lines;
    expect(lines).toHaveLength(2);
    expect(lines.find((l) => l.customSpec)?.quantity).toBe(1);
  });

  it("plain taps of the same dish still merge", () => {
    useTicketStore.getState().addItem(base);
    useTicketStore.getState().addItem(base);
    const lines = useTicketStore.getState().lines;
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe(2);
  });
});
