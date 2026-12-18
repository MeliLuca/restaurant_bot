import { describe, expect, it } from "vitest";
import { buildUiTestRecord, isUiTestRecord } from "./record";

const base = {
  variant: "B" as const,
  device: "dev-1",
  table: "32",
  startedAt: Date.UTC(2026, 11, 11, 20, 0, 0),
  sentAt: Date.UTC(2026, 11, 11, 20, 0, 45),
  lines: 3,
  events: ["variation", "variation", "listRemove", "search"] as const,
  switched: false,
};

describe("buildUiTestRecord", () => {
  it("counts events and measures the round", () => {
    const r = buildUiTestRecord({ ...base, events: [...base.events] });
    expect(r.durationMs).toBe(45_000);
    expect(r.variationOpens).toBe(2);
    expect(r.listRemoves).toBe(1);
    expect(r.searchUsed).toBe(true);
    expect(r.startedAt).toBe("2026-12-11T20:00:00.000Z");
    expect(isUiTestRecord(r)).toBe(true);
  });

  it("never reports a negative duration", () => {
    const r = buildUiTestRecord({ ...base, events: [], sentAt: base.startedAt - 5 });
    expect(r.durationMs).toBe(0);
    expect(r.searchUsed).toBe(false);
  });
});

describe("isUiTestRecord", () => {
  it("rejects unknown variants and junk", () => {
    const r = buildUiTestRecord({ ...base, events: [] });
    expect(isUiTestRecord({ ...r, variant: "D" })).toBe(false);
    expect(isUiTestRecord({ ...r, device: "x".repeat(65) })).toBe(false);
    expect(isUiTestRecord(null)).toBe(false);
    expect(isUiTestRecord("hello")).toBe(false);
  });
});

describe("after the V1/V2 test", () => {
  it("accepts a record without V1/V2 fields", () => {
    const r = buildUiTestRecord({ ...base, events: [] });
    expect(isUiTestRecord(r)).toBe(true);
    expect("varMode" in r).toBe(false);
  });
});
