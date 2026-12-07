import { describe, expect, it } from "vitest";
import { base, burrata, crudo, data, item } from "./test-fixture";
import { suggestFromQuery } from "./suggest";

describe("suggestFromQuery", () => {
  const d = data(
    [item("a", "c-pizze", "A", 9), item("b", "c-pizze", "B", 6)],
    { a: [...base, burrata, crudo], b: base },
  );

  it("one known ingredient alone or a fragment is not enough", () => {
    expect(suggestFromQuery("burr", d, 0.3)).toBeNull();
    expect(suggestFromQuery("burrata", d, 0.3)).toBeNull();
  });

  it("a category plus one known ingredient suggests", () => {
    expect(suggestFromQuery("pizza burrata", d, 0.3)).not.toBeNull();
  });

  it("two known ingredients suggest without a category", () => {
    const p = suggestFromQuery("burrata crudo pistacchio", d, 0.3)!;
    expect(p.base.menuItemId).toBe("a");
    expect(p.modifiers.filter((m) => !m.isRemoval)).toHaveLength(1);
    expect(p.sourceText).toBe("burrata crudo pistacchio");
  });

  it("returns null when the dish exists as asked (0 variations)", () => {
    const exact = data([item("a", "c-pizze", "A", 9)], { a: [...base, burrata, crudo] });
    expect(suggestFromQuery("pizza burrata crudo", exact, 0.3)).toBeNull();
  });

  it("senza removes a known ingredient", () => {
    const p = suggestFromQuery("pizza crudo senza mozzarella", d, 0.3)!;
    expect(p).not.toBeNull();
    expect(p.modifiers.some((m) => m.isRemoval && /mozzarella/i.test(m.name))).toBe(true);
  });

  it("empty query is null", () => {
    expect(suggestFromQuery("  ", d, 0.3)).toBeNull();
  });

  it("bianca is a flag, not an unknown ingredient", () => {
    const p = suggestFromQuery("pizza bianca burrata crudo", d, 0.3)!;
    expect(p).not.toBeNull();
    expect(p.ingredients.some((x) => !x.ingredientId)).toBe(false);
    // the kitchen must read it: "bianca" belongs to the dish name, once
    expect(p.name).toMatch(/^Pizza bianca con /);
    expect(p.name.match(/bianca/gi)).toHaveLength(1);
    expect(p.modifiers.some((m) => /bianca/i.test(m.name))).toBe(false);
  });

  it("a senza segment ends at con: what follows is asked again", () => {
    const p = suggestFromQuery("pizza crudo senza pomodoro con burrata", d, 0.3)!;
    expect(p).not.toBeNull();
    expect(p.modifiers.some((m) => m.isRemoval && /pomodoro/i.test(m.name))).toBe(true);
    expect(p.modifiers.some((m) => m.isRemoval && /burrata/i.test(m.name))).toBe(false);
  });
});
