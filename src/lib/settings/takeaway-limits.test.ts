import { describe, expect, it } from "vitest";
import { activeCount, parsePieces, windowChoices } from "./takeaway-limits";

describe("parsePieces", () => {
  it("accepts whole numbers above zero only", () => {
    expect(parsePieces(" 20 ")).toBe(20);
    for (const bad of ["", "0", "-1", "1.5", "a", "100000"]) expect(parsePieces(bad)).toBeNull();
  });
});

describe("windowChoices", () => {
  it("offers 1 to 4 slots, up to 4 hours", () => {
    expect(windowChoices(30, 30)).toEqual([30, 60, 90, 120]);
    expect(windowChoices(90 as number, 90)).toEqual([90, 180]);
  });
  it("keeps a saved window that does not line up with the slots", () => {
    expect(windowChoices(30, 45)).toEqual([30, 45, 60, 90, 120]);
  });
});

describe("activeCount", () => {
  it("counts the rules that are on", () => {
    expect(activeCount([{ is_active: true }, { is_active: false }])).toBe(1);
  });
});
