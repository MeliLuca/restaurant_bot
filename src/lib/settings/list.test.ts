import { describe, expect, it } from "vitest";
import { filterByText, toggleAllShown, toggleOne } from "./list";

describe("filterByText", () => {
  const rows = ["Caffè", "Prosciutto cotto", "Prosciutto crudo"];
  const find = (q: string) => filterByText(rows, q, (r) => r);

  it("ignora accenti, maiuscole e ordine delle parole", () => {
    expect(find("CAFFE")).toEqual(["Caffè"]);
    expect(find("crudo pros")).toEqual(["Prosciutto crudo"]);
  });
  it("ricerca vuota o di sola punteggiatura: tutto", () => {
    expect(find("  ")).toEqual(rows);
    expect(find("—")).toEqual(rows);
  });
  it("nessun risultato: lista vuota", () => {
    expect(find("prosciutto xyz")).toEqual([]);
  });
});

describe("selezione", () => {
  it("seleziona tutti agisce solo sui visibili", () => {
    expect(Array.from(toggleAllShown(new Set(["x"]), ["a", "b"])).sort()).toEqual(["a", "b", "x"]);
    expect(Array.from(toggleAllShown(new Set(["x", "a", "b"]), ["a", "b"]))).toEqual(["x"]);
    expect(Array.from(toggleAllShown(new Set(["x"]), []))).toEqual(["x"]);
  });
  it("visibili selezionati solo in parte: li completa", () => {
    expect(Array.from(toggleAllShown(new Set(["a"]), ["a", "b"])).sort()).toEqual(["a", "b"]);
  });
  it("toggleOne non modifica l'originale", () => {
    const s = new Set(["a"]);
    expect(Array.from(toggleOne(s, "a"))).toEqual([]);
    expect(Array.from(toggleOne(s, "b")).sort()).toEqual(["a", "b"]);
    expect(Array.from(s)).toEqual(["a"]);
  });
});
