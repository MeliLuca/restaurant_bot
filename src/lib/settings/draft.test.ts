import { describe, expect, it } from "vitest";
import { rebaseDraft } from "./draft";

describe("rebaseDraft", () => {
  const stored = { meal: "105", late: "15", ids: ["a", "b"] };

  it("riletti gli stessi valori, la bozza resta", () => {
    const draft = { ...stored, meal: "110" };
    expect(rebaseDraft(draft, stored, { ...stored, ids: ["a", "b"] })).toEqual(draft);
  });
  it("cambia solo il campo salvato altrove", () => {
    const draft = { ...stored, meal: "110" };
    expect(rebaseDraft(draft, stored, { ...stored, late: "20" })).toEqual({
      ...stored,
      meal: "110",
      late: "20",
    });
  });
  it("sullo stesso campo vince il valore salvato", () => {
    const draft = { ...stored, ids: ["a"] };
    expect(rebaseDraft(draft, stored, { ...stored, ids: ["c"] }).ids).toEqual(["c"]);
  });
});
