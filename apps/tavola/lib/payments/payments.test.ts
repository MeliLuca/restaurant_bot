import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { CreatePaymentResponse, JoinResponse, PaymentView, PullResponse, StateResponse } from "@rms/qr-contracts";
import { db } from "../db";
import * as G from "../guest/handlers";
import {
  body,
  bridgeCall,
  closeDb,
  cookieFrom,
  fixtures,
  freshIp,
  guestRequest,
  resetDb,
  seed,
  setupTestDb,
  TOKEN,
  ORDER,
  type Phone,
} from "../test/helpers";
import { mockWebhookRequest } from "./mock";
import { completeMockCheckout } from "./mock-checkout";
import { webhook } from "./webhook";

const available = setupTestDb("payments");

// fixture bill: total 50.76, 10.80 already paid (Margherita) → 39.96 left
const ACQUA = "4da85a6f-d7d9-54df-8845-82987d230d52"; // 2 × 2.50
const CARBONARA = "e45863d8-9cfe-57d7-9ee9-f500c02761e7"; // 2 × 13.00
const COPERTO = "c70cc5da-9003-541a-b81b-1ea85f9b6e57"; // 3 × 2.00
const MARGHERITA_PAID = "545335db-6a14-5ce1-9e25-652b288acc52";

async function phone(): Promise<Phone> {
  const res = await G.join(guestRequest("POST", "join", { body: { qrToken: TOKEN }, ip: freshIp() }));
  const b = JoinResponse.parse(await body(res));
  return { cookie: cookieFrom(res), deviceId: b.deviceId, sessionId: b.sessionId, label: b.deviceLabel };
}
const pay = (p: Phone, b: unknown) => G.startPayment(guestRequest("POST", "payments", { cookie: p.cookie, body: b }));
async function payOk(p: Phone, b: unknown) {
  const res = await pay(p, b);
  expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
  return CreatePaymentResponse.parse(await body(res));
}
const errCode = async (res: Response) => (await body(res))?.error?.code;
async function refOf(paymentId: string): Promise<string> {
  const [r] = await db()<{ provider_ref: string }[]>`select provider_ref from payments where id = ${paymentId}`;
  return r!.provider_ref;
}
const hook = (ref: string, status: "succeeded" | "failed" | "canceled") =>
  webhook(mockWebhookRequest(ref, status), "mock");
const status = async (p: Phone, id: string) =>
  PaymentView.parse(await body(await G.paymentStatus(guestRequest("GET", `payments/${id}`, { cookie: p.cookie }), id)))
    .status;

describe.skipIf(!available)("payments", () => {
  beforeEach(async () => {
    await resetDb();
    await seed();
  });
  afterAll(closeDb);

  it("computes every amount server-side from the bill", async () => {
    const p = await phone();
    const full = await payOk(p, { mode: "full", amountCents: 1 });
    expect(full.amountCents).toBe(3996);
    expect(full.redirectUrl).toBe(`http://localhost:3100/pay/mock/${full.paymentId}`);
    await hook(await refOf(full.paymentId), "canceled");

    const items = await payOk(p, { mode: "items", itemIds: [CARBONARA] });
    expect(items.amountCents).toBe(2808); // 26.00 + 8 %
    await hook(await refOf(items.paymentId), "failed");

    const even = await payOk(p, { mode: "even", shares: 3 });
    expect(even.amountCents).toBe(1332); // 39.96 / 3
  });

  it("refuses modes switched off", async () => {
    await bridgeCall("settings", { ...fixtures.settings, payModes: { full: false, items: true, even: false } });
    const p = await phone();
    expect(await errCode(await pay(p, { mode: "full" }))).toBe("payment_mode_disabled");
    expect(await errCode(await pay(p, { mode: "even", shares: 2 }))).toBe("payment_mode_disabled");
    expect((await pay(p, { mode: "items", itemIds: [ACQUA] })).status).toBe(200);
  });

  it("locks the chosen lines against other phones", async () => {
    const a = await phone();
    const b = await phone();
    const first = await payOk(a, { mode: "items", itemIds: [CARBONARA] });
    expect(await errCode(await pay(b, { mode: "items", itemIds: [CARBONARA, ACQUA] }))).toBe("items_locked");
    expect(await errCode(await pay(b, { mode: "full" }))).toBe("items_locked");
    const s = StateResponse.parse(await body(await G.state(guestRequest("GET", "state", { cookie: b.cookie }))));
    expect(s.lockedItemIds).toEqual([CARBONARA]);
    expect(s.payments.map((x) => x.status)).toEqual(["pending"]);

    // the rest can be paid meanwhile, and its amount leaves the locked line out
    const second = await payOk(b, { mode: "items", itemIds: [ACQUA, COPERTO] });
    // 39.96 − 28.08 in progress: ACQUA + COPERTO clear the rest → exactly 11.88
    expect(second.amountCents).toBe(1188);
    expect(await errCode(await pay(b, { mode: "items", itemIds: [MARGHERITA_PAID] }))).toBe("nothing_to_pay");
    expect(await errCode(await pay(b, { mode: "items", itemIds: ["99999999-9999-4999-8999-999999999999"] }))).toBe(
      "invalid",
    );

    // a failed payment unlocks its lines
    await hook(await refOf(first.paymentId), "failed");
    await hook(await refOf(second.paymentId), "canceled");
    expect((await pay(b, { mode: "items", itemIds: [CARBONARA] })).status).toBe(200);
  });

  it("a full payment in progress locks everything", async () => {
    const a = await phone();
    const b = await phone();
    await payOk(a, { mode: "full" });
    expect(await errCode(await pay(b, { mode: "items", itemIds: [ACQUA] }))).toBe("items_locked");
    expect(await errCode(await pay(b, { mode: "even", shares: 2 }))).toBe("items_locked");
    const s = StateResponse.parse(await body(await G.state(guestRequest("GET", "state", { cookie: b.cookie }))));
    expect(s.lockedItemIds.sort()).toEqual([ACQUA, CARBONARA, COPERTO].sort());
  });

  it("expires stale locks", async () => {
    const a = await phone();
    const first = await payOk(a, { mode: "items", itemIds: [CARBONARA] });
    await db()`update payments set locked_until = now() - interval '1 second' where id = ${first.paymentId}`;
    expect((await pay(a, { mode: "items", itemIds: [CARBONARA] })).status).toBe(200);
    expect(await status(a, first.paymentId)).toBe("expired");
    // money taken after the lock ran out is still kept
    await hook(await refOf(first.paymentId), "succeeded");
    expect(await status(a, first.paymentId)).toBe("succeeded");
  });

  it("nothing to pay without a bill or once it is all paid", async () => {
    await db()`delete from bill_snapshots`;
    const p = await phone();
    expect(await errCode(await pay(p, { mode: "full" }))).toBe("nothing_to_pay");
    await bridgeCall("bills", {
      bills: [{ ...fixtures.bill, version: "paid", order: { ...fixtures.bill.order, total: 10.8 } }],
    });
    expect(await errCode(await pay(p, { mode: "full" }))).toBe("nothing_to_pay");
  });

  it("webhook: forward-only, idempotent, signed", async () => {
    const p = await phone();
    const { paymentId } = await payOk(p, { mode: "items", itemIds: [ACQUA] });
    const ref = await refOf(paymentId);
    expect((await hook(ref, "succeeded")).status).toBe(200);
    expect((await hook(ref, "succeeded")).status).toBe(200);
    expect((await hook(ref, "canceled")).status).toBe(200);
    expect(await status(p, paymentId)).toBe("succeeded");
    const [row] = await db()`select succeeded_at from payments where id = ${paymentId}`;
    expect(row!.succeeded_at).toBeInstanceOf(Date);

    // bad signature
    const bad = mockWebhookRequest(ref, "failed");
    const forged = new Request(bad.url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-mock-signature": "00" },
      body: JSON.stringify({ providerRef: ref, status: "failed" }),
    });
    expect((await webhook(forged, "mock")).status).toBe(400);
    // a provider that is not the active one
    expect((await webhook(mockWebhookRequest(ref, "failed"), "stripe")).status).toBe(400);
    // unknown success: 503 so the provider retries, nothing changes
    expect((await hook("mock_unknown", "succeeded")).status).toBe(503);
    // unknown failure: nothing to keep, plain 200
    expect((await hook("mock_unknown", "failed")).status).toBe(200);
    expect(await status(p, paymentId)).toBe("succeeded");

    // a succeeded payment keeps its lines locked until the bill shows them paid
    expect(await errCode(await pay(p, { mode: "items", itemIds: [ACQUA] }))).toBe("items_locked");
    // and the next full payment is the balance minus it (39.96 − 5.40)
    expect((await payOk(p, { mode: "full" })).amountCents).toBe(3456);
  });

  it("webhook that beats the provider_ref write still lands (by payment id)", async () => {
    const p = await phone();
    const { paymentId } = await payOk(p, { mode: "items", itemIds: [ACQUA] });
    // as if the webhook arrived before createCheckout's provider_ref update
    await db()`update payments set provider_ref = null, status = 'created' where id = ${paymentId}`;
    const res = await webhook(mockWebhookRequest("mock_early", "succeeded", paymentId), "mock");
    expect(res.status).toBe(200);
    const [row] = await db()`select status, provider_ref from payments where id = ${paymentId}`;
    expect(row).toMatchObject({ status: "succeeded", provider_ref: "mock_early" });
  });

  it("a late success wins over failed/canceled: the money was taken", async () => {
    const p = await phone();
    const { paymentId } = await payOk(p, { mode: "items", itemIds: [ACQUA] });
    const ref = await refOf(paymentId);
    await hook(ref, "canceled");
    expect(await status(p, paymentId)).toBe("canceled");
    await hook(ref, "succeeded");
    expect(await status(p, paymentId)).toBe("succeeded");
  });

  it("mock checkout page pays through the webhook path", async () => {
    const p = await phone();
    const { paymentId } = await payOk(p, { mode: "full" });
    const next = await completeMockCheckout(paymentId, "succeeded");
    expect(next).toBe(`http://localhost:3100/pay/return/${paymentId}`);
    expect(await status(p, paymentId)).toBe("succeeded");
  });

  it("bridge pull → ack records the payment once", async () => {
    const p = await phone();
    const { paymentId } = await payOk(p, { mode: "even", shares: 4 });
    expect(PullResponse.parse((await bridgeCall("pull", {})).body).payments).toEqual([]);
    await hook(await refOf(paymentId), "succeeded");

    const pulled = PullResponse.parse((await bridgeCall("pull", {})).body);
    expect(pulled.payments).toHaveLength(1);
    expect(pulled.payments[0]).toMatchObject({
      paymentId,
      orderId: ORDER,
      mode: "even",
      shares: 4,
      itemIds: [],
      amountCents: 999,
      provider: "mock",
    });

    const local = "66666666-6666-4666-8666-666666666666";
    const ackBody = { rounds: [], payments: [{ paymentId, status: "recorded_with_mismatch", localPaymentId: local }] };
    expect((await bridgeCall("ack", ackBody)).status).toBe(200);
    expect((await bridgeCall("ack", ackBody)).status).toBe(200);
    // a late "failed" for an already recorded payment changes nothing
    await bridgeCall("ack", { rounds: [], payments: [{ paymentId, status: "failed" }] });
    const [row] = await db()`select status, record_status, local_payment_id from payments where id = ${paymentId}`;
    expect(row).toMatchObject({ status: "recorded", record_status: "recorded_with_mismatch", local_payment_id: local });
    expect(PullResponse.parse((await bridgeCall("pull", {})).body).payments).toEqual([]);
    expect(await status(p, paymentId)).toBe("recorded");
  });

  it("a payment the bridge failed to record is offered again later", async () => {
    const p = await phone();
    const { paymentId } = await payOk(p, { mode: "items", itemIds: [ACQUA] });
    await hook(await refOf(paymentId), "succeeded");
    await bridgeCall("ack", { rounds: [], payments: [{ paymentId, status: "failed", message: "db down" }] });
    expect(PullResponse.parse((await bridgeCall("pull", {})).body).payments).toEqual([]);
    await db()`update payments set recorded_at = now() - interval '2 minutes' where id = ${paymentId}`;
    const again = PullResponse.parse((await bridgeCall("pull", {})).body).payments;
    expect(again.map((x) => [x.paymentId, x.itemIds])).toEqual([[paymentId, [ACQUA]]]);
  });
});

describe.skipIf(!available)("no usable provider", () => {
  beforeEach(async () => {
    await resetDb();
    await seed();
  });
  afterAll(() => {
    process.env.QR_PAYMENT_PROVIDER = "mock";
    delete process.env.QR_ALLOW_MOCK_PAYMENTS;
    (process.env as Record<string, string>).NODE_ENV = "test";
  });

  async function expectNoPayments() {
    const p = await phone();
    const s = StateResponse.parse(await body(await G.state(guestRequest("GET", "state", { cookie: p.cookie }))));
    expect(s.settings.payModes).toEqual({ full: false, items: false, even: false });
    expect(await errCode(await pay(p, { mode: "full" }))).toBe("payment_mode_disabled");
    expect((await webhook(mockWebhookRequest("mock_x", "succeeded"), "mock")).status).toBe(400);
  }

  it("unset provider: no Paga, payments refused", async () => {
    process.env.QR_PAYMENT_PROVIDER = "";
    await expectNoPayments();
  });

  it("mock in production is refused unless explicitly allowed", async () => {
    process.env.QR_PAYMENT_PROVIDER = "mock";
    (process.env as Record<string, string>).NODE_ENV = "production";
    await expectNoPayments();
    process.env.QR_ALLOW_MOCK_PAYMENTS = "1";
    const p = await phone();
    expect((await pay(p, { mode: "full" })).status).toBe(200);
  });
});
