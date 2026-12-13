import { describe, expect, it } from "vitest";
import { emptyRow, isEmptyRow, normaliseTime, parseBulkRows, type BulkRow } from "./bulk-rows";

const DAY = "2026-12-20";

function row(p: Partial<BulkRow>): BulkRow {
  return { ...emptyRow(), ...p };
}

describe("parseBulkRows", () => {
  it("skips empty rows without errors", () => {
    const res = parseBulkRows([emptyRow(), emptyRow()], DAY);
    expect(res.valid).toEqual([]);
    expect(res.errors.size).toBe(0);
  });

  it("a new row may carry a time and still be empty", () => {
    expect(isEmptyRow(emptyRow("20:00"))).toBe(true);
  });

  it("parses a full row", () => {
    const r = row({ name: "  Rossi ", party: "4", time: "20:30", phone: "333", tagIds: ["t1"] });
    const { valid, errors } = parseBulkRows([r], DAY);
    expect(errors.size).toBe(0);
    expect(valid).toHaveLength(1);
    expect(valid[0].customerName).toBe("Rossi");
    expect(valid[0].partySize).toBe(4);
    expect(valid[0].phone).toBe("333");
    expect(valid[0].tagIds).toEqual(["t1"]);
    const d = valid[0].reservedAt;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([
      2026, 11, 20, 20, 30,
    ]);
  });

  it("a row with only tags is incomplete, not dropped", () => {
    const r = row({ tagIds: ["t1"] });
    const { valid, errors } = parseBulkRows([r], DAY);
    expect(valid).toEqual([]);
    expect(errors.get(r.key)).toEqual(["name", "party", "time"]);
  });

  it("a row with only a phone is incomplete", () => {
    const r = row({ phone: "333" });
    expect(parseBulkRows([r], DAY).errors.get(r.key)).toEqual(["name", "party", "time"]);
  });

  it.each(["0", "-2", "2.5", "abc", ""])("party %j is invalid", (party) => {
    const r = row({ name: "A", party, time: "20:00" });
    expect(parseBulkRows([r], DAY).errors.get(r.key)).toEqual(["party"]);
  });

  it.each(["25:00", "", "8:5", "20:60"])("time %j is invalid", (time) => {
    const r = row({ name: "A", party: "2", time });
    expect(parseBulkRows([r], DAY).errors.get(r.key)).toEqual(["time"]);
  });

  it("accepts 8:30 as 08:30", () => {
    expect(normaliseTime("8:30")).toBe("08:30");
    const r = row({ name: "A", party: "2", time: "8:30" });
    const { valid } = parseBulkRows([r], DAY);
    expect(valid[0].reservedAt.getHours()).toBe(8);
  });

  it("carries the note, trimmed; a note alone makes the row incomplete", () => {
    const full = row({ name: "A", party: "2", time: "20:00", notes: "  Vedi messanger " });
    expect(parseBulkRows([full], DAY).valid[0].notes).toBe("Vedi messanger");
    const only = row({ notes: "Sedie basse" });
    expect(parseBulkRows([only], DAY).errors.get(only.key)).toEqual(["name", "party", "time"]);
  });

  it("phone is optional", () => {
    const r = row({ name: "A", party: "2", time: "20:00", phone: "" });
    expect(parseBulkRows([r], DAY).valid).toHaveLength(1);
  });

  it("gives every row its own key", () => {
    expect(emptyRow().key).not.toBe(emptyRow().key);
  });
});
