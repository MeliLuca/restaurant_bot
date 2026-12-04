import { describe, expect, it } from "vitest";
import {
  AckBody,
  BillSnapshot,
  MenuSnapshot,
  PaymentAck,
  PaymentRecord,
  PushSessionsBody,
  Round,
  RoundResult,
  SettingsSnapshot,
  StateResponse,
} from "./src";
import { previewEvenShareCents, previewItemsPaymentCents } from "@/lib/pos/bill-preview";
import { remainingBalanceCents } from "@/lib/money";
import menu from "./fixtures/menu.json";
import settings from "./fixtures/settings.json";
import openTables from "./fixtures/open-tables.json";
import bill from "./fixtures/bill.json";
import round from "./fixtures/round.json";
import roundResult from "./fixtures/round-result.json";
import paymentRecord from "./fixtures/payment-record.json";
import paymentAck from "./fixtures/payment-ack.json";
import state from "./fixtures/state.json";

// The fixtures are what every parallel session builds and tests against, so
// they must always satisfy the contracts they illustrate.
describe("fixtures match the contracts", () => {
  it.each([
    ["menu", MenuSnapshot, menu],
    ["settings", SettingsSnapshot, settings],
    ["open-tables", PushSessionsBody, openTables],
    ["bill", BillSnapshot, bill],
    ["round", Round, round],
    ["round-result", RoundResult, roundResult],
    ["payment-record", PaymentRecord, paymentRecord],
    ["payment-ack", PaymentAck, paymentAck],
    ["state", StateResponse, state],
  ] as const)("%s", (_name, schema, data) => {
    const r = schema.safeParse(data);
    expect(r.success ? null : r.error.issues).toBeNull();
  });

  it("ack body wraps results", () => {
    expect(AckBody.safeParse({ rounds: [roundResult], payments: [paymentAck] }).success).toBe(true);
  });
});

describe("the bill snapshot feeds bill-preview unchanged", () => {
  const b = BillSnapshot.parse(bill);

  it("remaining = total minus payments", () => {
    // 47.00 total (IVA inclusa), 10.80 already paid online
    expect(remainingBalanceCents(b.order, b.payments)).toBe(3620);
  });

  it("paying the water lines charges their (IVA inclusa) price", () => {
    const water = b.lines.find((l) => l.name.startsWith("Acqua"))!;
    expect(previewItemsPaymentCents(b.order, b.lines, b.payments, [water.id])).toBe(500);
  });

  it("an even share of the remainder", () => {
    expect(previewEvenShareCents(b.order, b.payments, 3)).toBe(1207);
  });
});
