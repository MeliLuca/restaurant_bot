// Assistente AI — order task: the price of a dish that is not on the menu.
// The logic lives in the shared, client-safe library (the menu search uses it
// too); this module only re-exports it for the order pipeline. OrderData is a
// superset of DishData, so it is passed as is.

export {
  askedIngredients,
  overlapWith,
  proposeCustomDish,
  rankCandidates,
  variationFor,
  type AskedIngredient,
  type Candidate,
  type DishData,
} from "@/lib/custom-dish/propose";
