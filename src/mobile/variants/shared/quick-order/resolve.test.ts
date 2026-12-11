import { describe, expect, it } from "vitest";
import { quickTableSuggestions, resolveQuickTable } from "./resolve";

const tables = [
  { id: "t32", name: "32" },
  { id: "t102", name: "102" },
  { id: "t102-1", name: "102/1" },
  { id: "tb", name: "Bar" },
  { id: "t3", name: "3" },
];

describe("resolveQuickTable", () => {
  it("matches an exact name", () => {
    expect(resolveQuickTable("32", tables)).toEqual({ tableId: "t32", subtable: null });
  });
  it("ignores case and surrounding whitespace", () => {
    expect(resolveQuickTable("  bAR ", tables)).toEqual({ tableId: "tb", subtable: null });
  });
  it("prefers a real table named 102/1 over base + sub", () => {
    expect(resolveQuickTable("102/1", tables)).toEqual({ tableId: "t102-1", subtable: null });
  });
  it("reads 32/2 as table 32, subtable 2", () => {
    expect(resolveQuickTable("32/2", tables)).toEqual({ tableId: "t32", subtable: "2" });
  });
  it("splits at the last slash", () => {
    expect(resolveQuickTable("102/1/3", tables)).toEqual({ tableId: "t102-1", subtable: "3" });
  });
  it("returns null for unknown tables", () => {
    expect(resolveQuickTable("999", tables)).toBeNull();
    expect(resolveQuickTable("999/1", tables)).toBeNull();
    expect(resolveQuickTable("32/", tables)).toBeNull();
    expect(resolveQuickTable("/2", tables)).toBeNull();
  });
  it("returns null for empty input", () => {
    expect(resolveQuickTable("", tables)).toBeNull();
    expect(resolveQuickTable("   ", tables)).toBeNull();
  });
});

describe("quickTableSuggestions", () => {
  it("lists names starting with the typed text, max 4", () => {
    expect(quickTableSuggestions("10", tables).map((t) => t.name)).toEqual(["102", "102/1"]);
    expect(quickTableSuggestions("", tables)).toEqual([]);
  });
});
