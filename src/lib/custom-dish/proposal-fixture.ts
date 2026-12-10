// Test-only: a hand-built "Su misura" proposal (pizza with burrata, crudo,
// an unknown ingredient, + pistacchio / − basilico against its base).
import type { CustomDishProposal } from "@/lib/ai/contracts/order";

export function proposal(over: Partial<CustomDishProposal> = {}): CustomDishProposal {
  return {
    kind: "custom",
    sourceText: "pizza burrata crudo nduja pistacchio senza basilico",
    quantity: 1,
    name: "Pizza con burrata, prosciutto crudo, nduja e pistacchio",
    categoryId: "c-pizze",
    categoryName: "Pizza",
    ingredients: [
      { name: "Pomodoro", written: "", ingredientId: "pom", implied: true },
      { name: "Mozzarella", written: "", ingredientId: "moz", implied: true },
      { name: "Burrata", written: "burrata", ingredientId: "burrata", implied: false },
      { name: "Prosciutto crudo", written: "crudo", ingredientId: "crudo", implied: false },
      { name: "nduja", written: "nduja", ingredientId: null, implied: false },
    ],
    mode: "variation",
    base: {
      menuItemId: "m-bc",
      name: "Burrata e crudo",
      caption: null,
      price: 9,
      allowsVariations: true,
    },
    overlap: 0.6,
    modifiers: [
      { ingredientId: "pist", name: "Pistacchio", priceAdjustment: 1.5, isRemoval: false },
      { ingredientId: "bas", name: "Basilico", priceAdjustment: 0, isRemoval: true, creditPrice: 0.5 },
    ],
    price: 10.5,
    breakdown: [],
    similar: [],
    range: { min: 9, max: 12 },
    ...over,
  };
}
