import { describe, expect, it } from "vitest";
import {
  pickedUnits,
  previewItemsPaymentCents,
  previewUnitsPaymentCents,
  stepPick,
  togglePick,
} from "./bill-preview";

// 2 caffè on one line (2 taps merged), one guest pays 1 (user request 2026-12-11)
const order = { total: 13, tax_rate: 0.1 };
const items = [
  { id: "caffe", unit_price: 1.5, quantity: 2, paid_by_payment_id: null },
  { id: "pizza", unit_price: 10, quantity: 1, paid_by_payment_id: null },
];

describe("unit picks", () => {
  it("tap takes the whole line, tap again drops it", () => {
    const p = togglePick(new Map(), items[0]);
    expect(p.get("caffe")).toBe(2);
    expect(togglePick(p, items[0]).has("caffe")).toBe(false);
  });

  it("−/+ stays within 0..quantity, 0 drops the line", () => {
    let p = stepPick(new Map(), items[0], 1);
    expect(p.get("caffe")).toBe(1);
    p = stepPick(stepPick(p, items[0], 1), items[0], 1);
    expect(p.get("caffe")).toBe(2);
    p = stepPick(stepPick(p, items[0], -1), items[0], -1);
    expect(p.has("caffe")).toBe(false);
  });

  it("1 of 2 caffè charges one caffè", () => {
    expect(previewUnitsPaymentCents(order, items, [], new Map([["caffe", 1]]))).toBe(150);
    expect(pickedUnits(new Map([["caffe", 1], ["pizza", 1]]))).toBe(2);
  });

  it("whole lines charge exactly as before", () => {
    const picks = new Map([["caffe", 2]]);
    expect(previewUnitsPaymentCents(order, items, [], picks)).toBe(
      previewItemsPaymentCents(order, items, [], ["caffe"]),
    );
    // everything left → the remaining balance
    expect(previewUnitsPaymentCents(order, items, [], new Map([["caffe", 2], ["pizza", 1]]))).toBe(1300);
  });

  it("everything but one caffè is not the whole bill", () => {
    expect(previewUnitsPaymentCents(order, items, [], new Map([["caffe", 1], ["pizza", 1]]))).toBe(1150);
  });
});
