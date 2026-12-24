import { describe, expect, it } from "vitest";
import { abundant, portionRows } from "./portions";

describe("abundant", () => {
  it("puts the house word in front, once", () => {
    expect(abundant("radicchio")).toBe("abbondante radicchio");
    expect(abundant("Abbondante mozzarella")).toBe("Abbondante mozzarella");
  });
});

describe("portionRows", () => {
  const add = (name: string) => ({ name, isRemoval: false });
  const rm = (name: string) => ({ name, isRemoval: true });

  it("an ingredient added twice is one row, amounts summed", () => {
    const rows = portionRows([rm("speck"), add("radicchio"), add("noci"), add("radicchio")], [0, 2, 1.5, 1.1]);
    expect(rows.map((r) => [r.name, r.amount])).toEqual([
      ["speck", 0],
      ["abbondante radicchio", 3.1],
      ["noci", 1.5],
    ]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(3);
  });

  it("removed and added never join", () => {
    expect(portionRows([rm("speck"), add("speck")]).map((r) => r.name)).toEqual(["speck", "speck"]);
  });

  it("reads the rows of a sent order too", () => {
    const m = { name: "radicchio", is_removal: false, id: "1" };
    const rows = portionRows([m, { ...m, id: "2" }]);
    expect(rows).toHaveLength(1);
    expect(rows[0].mod.id).toBe("1");
  });
});
