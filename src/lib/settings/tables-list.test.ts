import { describe, expect, it } from "vitest";
import {
  capacitiesOf,
  filterTables,
  tagsOnSelected,
  tagUsage,
} from "./tables-list";

const tag = (id: string) => ({ id, name: id });
const table = (name: string, capacity: number, tags: string[] = []) => ({
  id: name,
  name,
  capacity,
  table_tags: tags.map(tag),
});
const tables = [table("T1", 2, ["tv"]), table("T2", 4), table("Sala 3", 4, ["tv", "bimbi"])];
const names = (list: { name: string }[]) => list.map((t) => t.name);

describe("filterTables", () => {
  it("shows everything with no query and no filter", () => {
    expect(filterTables(tables, { query: "", tagId: null, capacity: null })).toEqual(tables);
  });
  it("combines name, tag and seats", () => {
    expect(names(filterTables(tables, { query: "", tagId: "tv", capacity: null }))).toEqual(["T1", "Sala 3"]);
    expect(names(filterTables(tables, { query: "", tagId: "tv", capacity: 4 }))).toEqual(["Sala 3"]);
    expect(names(filterTables(tables, { query: "sala", tagId: null, capacity: 2 }))).toEqual([]);
  });
});

describe("capacitiesOf", () => {
  it("lists each number of seats once, smallest first", () => {
    expect(capacitiesOf([table("a", 8), table("b", 2), table("c", 8)])).toEqual([2, 8]);
  });
});

describe("tag counts", () => {
  it("counts the tables of each tag", () => {
    expect(tagUsage(tables).get("tv")).toBe(2);
    expect(tagUsage(tables).get("bimbi")).toBe(1);
    expect(tagUsage(tables).get("x")).toBeUndefined();
  });
  it("lists the tags found on the selected tables", () => {
    expect(Array.from(tagsOnSelected(tables, new Set(["T1", "T2"])))).toEqual(["tv"]);
  });
});
