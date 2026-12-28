import { describe, expect, it } from "vitest";
import { dishCounts, unavailableDishes } from "./availability-list";

const ing = (id: string, is_available = true) => ({ id, name: id, is_available });
const dish = (name: string, is_available: boolean, ingredients: ReturnType<typeof ing>[]) => ({
  id: name,
  name,
  is_available,
  ingredients,
});

describe("dishCounts", () => {
  it("counts the dishes using each ingredient", () => {
    const counts = dishCounts([
      dish("a", true, [ing("x"), ing("y")]),
      dish("b", false, [ing("x")]),
    ]);
    expect(counts.get("x")).toBe(2);
    expect(counts.get("y")).toBe(1);
  });
});

describe("unavailableDishes", () => {
  it("separates hand-removed dishes from those an ingredient blocks", () => {
    const { manual, blocked } = unavailableDishes([
      dish("ok", true, [ing("x")]),
      dish("off", false, [ing("z", false)]),
      dish("blocked", true, [ing("x"), ing("z", false), ing("w", false)]),
    ]);
    expect(manual.map((d) => d.name)).toEqual(["off"]);
    expect(blocked).toEqual([{ dish: expect.objectContaining({ name: "blocked" }), missing: ["z", "w"] }]);
  });
});
