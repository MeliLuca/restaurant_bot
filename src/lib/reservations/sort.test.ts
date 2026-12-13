import { describe, expect, it } from "vitest";
import { nextSort, parseSort, sortReservations, type ReservationSort } from "./sort";

const at = (h: number, m = 0) => new Date(2026, 11, 31, h, m).toISOString();
const rows = [
  { id: "a", customer_name: "Mara", party_size: 28, reserved_at: at(20, 30) },
  { id: "b", customer_name: "èrica", party_size: 2, reserved_at: at(20) },
  { id: "c", customer_name: "alberto", party_size: 2, reserved_at: at(21) },
  { id: "d", customer_name: "Zeno", party_size: 10, reserved_at: at(19, 30) },
  { id: "e", customer_name: "Bruno", party_size: 10, reserved_at: at(20) },
];
const ids = (s: ReservationSort) => sortReservations(rows, s).map((r) => r.id);

describe("sortReservations", () => {
  it("time ascending / descending, ties always by name A→Z", () => {
    expect(ids({ key: "time", dir: "asc" })).toEqual(["d", "e", "b", "a", "c"]);
    expect(ids({ key: "time", dir: "desc" })).toEqual(["c", "a", "e", "b", "d"]);
  });

  it("name A→Z ignores case and accents (èrica with the e)", () => {
    expect(ids({ key: "name", dir: "asc" })).toEqual(["c", "e", "b", "a", "d"]);
    expect(ids({ key: "name", dir: "desc" })).toEqual(["d", "a", "b", "e", "c"]);
  });

  it("people, ties by time then name", () => {
    expect(ids({ key: "people", dir: "asc" })).toEqual(["b", "c", "d", "e", "a"]);
    expect(ids({ key: "people", dir: "desc" })).toEqual(["a", "d", "e", "b", "c"]);
  });

  it("does not change the input order", () => {
    const copy = rows.map((r) => r.id);
    sortReservations(rows, { key: "name", dir: "desc" });
    expect(rows.map((r) => r.id)).toEqual(copy);
  });
});

describe("nextSort", () => {
  it("same key flips the direction, another key starts ascending", () => {
    expect(nextSort({ key: "time", dir: "asc" }, "time")).toEqual({ key: "time", dir: "desc" });
    expect(nextSort({ key: "time", dir: "desc" }, "time")).toEqual({ key: "time", dir: "asc" });
    expect(nextSort({ key: "time", dir: "desc" }, "name")).toEqual({ key: "name", dir: "asc" });
  });
});

describe("parseSort", () => {
  it("reads a stored value, falls back to time ascending", () => {
    expect(parseSort("people:desc")).toEqual({ key: "people", dir: "desc" });
    expect(parseSort(null)).toEqual({ key: "time", dir: "asc" });
    expect(parseSort("junk")).toEqual({ key: "time", dir: "asc" });
    expect(parseSort("name:sideways")).toEqual({ key: "time", dir: "asc" });
  });
});
