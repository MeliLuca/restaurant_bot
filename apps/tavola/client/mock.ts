// In-browser fake of the guest API, used only when NEXT_PUBLIC_TAVOLA_MOCK=1.
// It answers the same paths with the same shapes as the real /api/s/* (the
// client validates them with the same zod schemas), seeded from the contract
// fixtures, so the whole UI can be used with no backend.
//
// - The table lives in localStorage (one per QR token) and the "cookie" in
//   sessionStorage, so two tabs of the same browser behave as two phones at
//   the same table with a shared cart.
// - A round turns accepted ~2 s after it is sent; in a round of two or more
//   lines the last one is rejected ("unavailable").
// - A payment goes pending → succeeded (~1.5 s) → recorded (~3 s), then the
//   bill shows it.
// - Add ?mock=<flag> to the URL to try the other screens:
//     reset · closed · disabled · offline · novars · fullonly · nopay · slow
//   (slow: rounds stay pending, to see the "call the waiter" warning).

import menuFixture from "@rms/qr-contracts/fixtures/menu.json";
import stateFixture from "@rms/qr-contracts/fixtures/state.json";
import billFixture from "@rms/qr-contracts/fixtures/bill.json";
import type {
  BillLine,
  BillSnapshot,
  CartLineView,
  GuestErrorCode,
  MenuItem,
  MenuSnapshot,
  PaymentView,
  RejectReason,
  RoundView,
  SettingsSnapshot,
  StateResponse,
} from "@rms/qr-contracts";
import { calcTotals, unitPriceWithModifiers } from "@/lib/money";
import { variationsToModifiers } from "@/lib/pos/variation-selection";
import { previewEvenShareCents, previewItemsPaymentCents, evenSharesLeft } from "@/lib/pos/bill-preview";
import { remainingBalanceCents } from "@/lib/money";

const ROUND_ACCEPT_MS = 2000;
const PAY_SUCCEED_MS = 1500;
const PAY_RECORD_MS = 3000;
const LATENCY_MS = 120;

interface MockCartLine {
  lineId: string;
  menuItemId: string;
  quantity: number;
  removedIds: string[];
  addedIds: string[];
  noteIds: string[];
  deviceId: string;
}

interface MockRound {
  roundId: string;
  createdAt: string;
  lines: Array<MockCartLine & { name: string }>;
  view: RoundView;
}

interface MockPayment {
  view: PaymentView;
  shares?: number;
}

interface MockTable {
  qrToken: string;
  sessionId: string;
  tableLabel: string;
  status: "active" | "closed";
  covers: number | null;
  settings: SettingsSnapshot;
  menu: MenuSnapshot;
  devices: Array<{ deviceId: string; label: string }>;
  cart: MockCartLine[];
  rounds: MockRound[];
  bill: BillSnapshot;
  payments: MockPayment[];
  restaurantOnline: boolean;
  slowRounds: boolean;
  rev: number;
}

interface MockCookie {
  qrToken: string;
  sessionId: string;
  deviceId: string;
}

// --- helpers -----------------------------------------------------------------

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  const h = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20)}`;
}

const now = () => new Date().toISOString();
const tableKey = (qr: string) => `tavola-mock:v1:${qr}`;
const COOKIE_KEY = "tavola-mock-cookie";

/** A few extra dishes on top of the fixture so the category rail and the
 * scroll-spy have something to scroll through. */
function extendMenu(base: MenuSnapshot): MenuSnapshot {
  const cat = (name: string) => base.categories.find((c) => c.name === name)?.id;
  const extra: Array<[string | undefined, string, string | null, number]> = [
    [cat("Antipasti"), "Frittatina di pasta", "Bucatini, besciamella, piselli, pancetta", 4.5],
    [cat("Antipasti"), "Montanare fritte", "Pizzette fritte con pomodoro e parmigiano", 7],
    [cat("Pizze"), "Diavola", "Pomodoro, mozzarella, salame piccante", 9],
    [cat("Pizze"), "Quattro formaggi", "Mozzarella, gorgonzola, fontina, parmigiano", 10],
    [cat("Pizze"), "Capricciosa", "Pomodoro, mozzarella, prosciutto cotto, funghi, carciofi, olive", 10.5],
    [cat("Primi"), "Gnocchi alla sorrentina", "Pomodoro, mozzarella, basilico, al forno", 11],
    [cat("Primi"), "Paccheri al ragù", null, 12.5],
    [cat("Bevande"), "Coca-Cola 33 cl", null, 3],
    [cat("Bevande"), "Vino rosso della casa ¼ l", null, 5],
  ];
  const items: MenuItem[] = extra
    .filter((e): e is [string, string, string | null, number] => !!e[0])
    .map(([categoryId, name, description, price], i) => ({
      id: uuid(),
      categoryId,
      name,
      description,
      photoUrl: null,
      price,
      sortOrder: 100 + i,
      available: true,
      allowsVariations: false,
      ingredients: [],
    }));
  return { ...base, items: [...base.items, ...items] };
}

function seedTable(qrToken: string): MockTable {
  const s = stateFixture as unknown as StateResponse;
  const giulia = s.cart.find((l) => !l.mine)!.addedBy;
  const menu = extendMenu(menuFixture as unknown as MenuSnapshot);
  return {
    qrToken,
    sessionId: uuid(),
    tableLabel: s.session.tableLabel,
    status: "active",
    covers: s.session.covers,
    settings: { ...s.settings },
    menu,
    devices: [giulia],
    cart: s.cart
      .filter((l) => !l.mine)
      .map((l) => ({
        lineId: l.lineId,
        menuItemId: l.menuItemId,
        quantity: l.quantity,
        removedIds: l.removed.map((r) => r.id),
        addedIds: l.added.map((r) => r.id),
        noteIds: l.notes.map((n) => n.id),
        deviceId: l.addedBy.deviceId,
      })),
    rounds: s.rounds.map((r) => ({ roundId: r.roundId, createdAt: r.createdAt, lines: [], view: r })),
    bill: structuredClone(billFixture as unknown as BillSnapshot),
    payments: s.payments.map((p) => ({ view: p })),
    restaurantOnline: true,
    slowRounds: false,
    rev: 1,
  };
}

function load(qr: string): MockTable | null {
  try {
    const raw = localStorage.getItem(tableKey(qr));
    return raw ? (JSON.parse(raw) as MockTable) : null;
  } catch {
    return null;
  }
}

function save(t: MockTable) {
  t.rev += 1;
  localStorage.setItem(tableKey(t.qrToken), JSON.stringify(t));
}

function readCookie(): MockCookie | null {
  try {
    const raw = sessionStorage.getItem(COOKIE_KEY);
    return raw ? (JSON.parse(raw) as MockCookie) : null;
  } catch {
    return null;
  }
}

class MockFail extends Error {
  constructor(
    readonly code: GuestErrorCode,
    readonly status: number,
  ) {
    super(code);
  }
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

// --- URL flags ---------------------------------------------------------------

let appliedFlag: string | null = null;

function applyUrlFlag(qr: string) {
  const flag = new URLSearchParams(window.location.search).get("mock");
  if (!flag || flag === appliedFlag) return;
  appliedFlag = flag;
  // drop the flag from the address bar so a reload does not apply it again
  const url = new URL(window.location.href);
  url.searchParams.delete("mock");
  window.history.replaceState(window.history.state, "", url);
  if (flag === "reset") {
    localStorage.removeItem(tableKey(qr));
    sessionStorage.removeItem(COOKIE_KEY);
    return;
  }
  const t = load(qr) ?? seedTable(qr);
  if (flag === "closed") t.status = "closed";
  if (flag === "disabled") t.settings = { ...t.settings, enabled: false };
  if (flag === "offline") t.restaurantOnline = false;
  if (flag === "novars") t.settings = { ...t.settings, allowVariations: false };
  if (flag === "fullonly") t.settings = { ...t.settings, payModes: { full: true, items: false, even: false } };
  if (flag === "nopay") t.settings = { ...t.settings, payModes: { full: false, items: false, even: false } };
  if (flag === "slow") t.slowRounds = true;
  save(t);
}

// --- time-driven changes (evaluated lazily on every request) -----------------

function advance(t: MockTable): boolean {
  let changed = false;
  const nowMs = Date.now();

  for (const r of t.rounds) {
    if (r.view.status !== "pending" || t.slowRounds || !t.restaurantOnline) continue;
    if (nowMs - Date.parse(r.createdAt) < ROUND_ACCEPT_MS) continue;
    const rejectLast = r.lines.length >= 2;
    const accepted: BillLine[] = [];
    r.view = {
      ...r.view,
      status: "accepted",
      lines: r.lines.map((l, i) => {
        const rejected = rejectLast && i === r.lines.length - 1;
        if (!rejected) accepted.push(toBillLine(t, l));
        return {
          lineId: l.lineId,
          name: l.name,
          quantity: l.quantity,
          status: rejected ? "rejected" : "accepted",
          ...(rejected ? { reason: "unavailable" as RejectReason } : {}),
        };
      }),
    };
    t.bill = rebill(t.bill, [...t.bill.lines, ...accepted]);
    changed = true;
  }

  for (const p of t.payments) {
    const age = nowMs - Date.parse(p.view.createdAt);
    if (p.view.status === "pending" && age >= PAY_SUCCEED_MS) {
      p.view = { ...p.view, status: "succeeded" };
      changed = true;
    }
    if (p.view.status === "succeeded" && age >= PAY_RECORD_MS) {
      p.view = { ...p.view, status: "recorded" };
      const billPaymentId = uuid();
      const lines =
        p.view.mode === "items"
          ? t.bill.lines.map((l) =>
              p.view.itemIds.includes(l.id) ? { ...l, paid_by_payment_id: billPaymentId } : l,
            )
          : t.bill.lines;
      t.bill = {
        ...rebill(t.bill, lines),
        payments: [
          ...t.bill.payments,
          {
            id: billPaymentId,
            kind: p.view.mode === "items" ? "items" : "even",
            amount: p.view.amountCents / 100,
            method: "online",
            createdAt: now(),
          },
        ],
      };
      changed = true;
    }
  }
  return changed;
}

function toBillLine(t: MockTable, l: MockCartLine): BillLine {
  const item = t.menu.items.find((i) => i.id === l.menuItemId)!;
  const mods = variationsToModifiers(item.ingredients, t.menu.pantry, {
    removedIds: l.removedIds,
    addedIds: l.addedIds,
  });
  const notes = l.noteIds
    .map((id) => t.menu.notes.find((n) => n.id === id)?.text)
    .filter(Boolean)
    .join(", ");
  return {
    id: uuid(),
    name: item.name,
    quantity: l.quantity,
    unit_price: unitPriceWithModifiers(item.price, mods),
    paid_by_payment_id: null,
    fraction_of: null,
    modifiers: mods.map((m) => ({ name: m.name, isRemoval: m.isRemoval })),
    notes: notes || null,
    source: "qr",
    isCoperto: false,
    createdAt: now(),
  };
}

function rebill(bill: BillSnapshot, lines: BillLine[]): BillSnapshot {
  const totals = calcTotals(
    lines.map((l) => ({ unitPrice: l.unit_price, quantity: l.quantity })),
    bill.order.tax_rate,
  );
  return {
    ...bill,
    version: `bill-mock-${Date.now()}`,
    order: { ...bill.order, ...totals },
    lines,
  };
}

// --- views ---------------------------------------------------------------------

function cartView(t: MockTable, me: string): CartLineView[] {
  return t.cart.flatMap((l) => {
    const item = t.menu.items.find((i) => i.id === l.menuItemId);
    if (!item) return [];
    const device = t.devices.find((d) => d.deviceId === l.deviceId) ?? { deviceId: l.deviceId, label: "?" };
    const mods = variationsToModifiers(item.ingredients, t.menu.pantry, {
      removedIds: l.removedIds,
      addedIds: l.addedIds,
    });
    return [
      {
        lineId: l.lineId,
        menuItemId: l.menuItemId,
        name: item.name,
        quantity: l.quantity,
        removed: l.removedIds.flatMap((id) => {
          const i = item.ingredients.find((x) => x.id === id);
          return i ? [{ id, name: i.name }] : [];
        }),
        added: l.addedIds.flatMap((id) => {
          const i = t.menu.pantry.find((x) => x.id === id);
          return i ? [{ id, name: i.name }] : [];
        }),
        notes: l.noteIds.flatMap((id) => {
          const n = t.menu.notes.find((x) => x.id === id);
          return n ? [{ id, text: n.text }] : [];
        }),
        unitPrice: unitPriceWithModifiers(item.price, mods),
        addedBy: device,
        mine: l.deviceId === me,
      },
    ];
  });
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function stateView(t: MockTable, cookie: MockCookie): StateResponse {
  const me = t.devices.find((d) => d.deviceId === cookie.deviceId)!;
  const locked = t.payments
    .filter((p) => ["created", "pending", "succeeded"].includes(p.view.status))
    .flatMap((p) => p.view.itemIds);
  const body: Omit<StateResponse, "etag"> = {
    session: { sessionId: t.sessionId, tableLabel: t.tableLabel, status: t.status, covers: t.covers },
    settings: t.settings,
    menuVersion: t.menu.version,
    me,
    cart: cartView(t, me.deviceId),
    rounds: t.rounds.map((r) => r.view),
    bill: t.bill,
    lockedItemIds: locked,
    payments: t.payments.map((p) => p.view),
    restaurantOnline: t.restaurantOnline,
  };
  return { etag: `W/"m-${hash(JSON.stringify(body))}"`, ...body };
}

function menuView(t: MockTable): MenuSnapshot {
  if (t.settings.allowVariations) return t.menu;
  return {
    ...t.menu,
    pantry: [],
    notes: [],
    items: t.menu.items.map((i) => ({ ...i, allowsVariations: false })),
  };
}

// --- router ----------------------------------------------------------------------

function session(): { t: MockTable; cookie: MockCookie } {
  const cookie = readCookie();
  if (!cookie) throw new MockFail("unauthorized", 401);
  applyUrlFlag(cookie.qrToken);
  const t = load(cookie.qrToken);
  if (!t || t.sessionId !== cookie.sessionId || !t.devices.some((d) => d.deviceId === cookie.deviceId)) {
    throw new MockFail("unauthorized", 401);
  }
  if (advance(t)) save(t);
  if (!t.settings.enabled) throw new MockFail("module_disabled", 403);
  return { t, cookie };
}

function activeSession() {
  const s = session();
  if (s.t.status === "closed") throw new MockFail("session_closed", 410);
  return s;
}

function route(method: string, path: string, body: unknown, headers: Headers): Response {
  if (method === "POST" && path === "/api/s/join") {
    const b = body as { qrToken: string; deviceName?: string };
    applyUrlFlag(b.qrToken);
    if (!/^[0-9a-f]{32}$/.test(b.qrToken)) throw new MockFail("not_found", 404);
    let t = load(b.qrToken);
    if (!t) {
      t = seedTable(b.qrToken);
      save(t);
    }
    if (!t.settings.enabled) throw new MockFail("module_disabled", 403);
    if (t.status === "closed") throw new MockFail("session_closed", 410);
    const cookie = readCookie();
    let device =
      cookie && cookie.qrToken === b.qrToken && cookie.sessionId === t.sessionId
        ? t.devices.find((d) => d.deviceId === cookie.deviceId)
        : undefined;
    if (!device) {
      if (t.devices.length >= 12) throw new MockFail("too_many_devices", 409);
      device = { deviceId: uuid(), label: b.deviceName?.trim() || `Telefono ${t.devices.length + 1}` };
      t.devices.push(device);
    } else if (b.deviceName?.trim() && b.deviceName.trim() !== device.label) {
      device.label = b.deviceName.trim();
    }
    save(t);
    sessionStorage.setItem(
      COOKIE_KEY,
      JSON.stringify({ qrToken: b.qrToken, sessionId: t.sessionId, deviceId: device.deviceId }),
    );
    return json(200, {
      sessionId: t.sessionId,
      deviceId: device.deviceId,
      deviceLabel: device.label,
      tableLabel: t.tableLabel,
    });
  }

  if (method === "GET" && path === "/api/s/state") {
    const { t, cookie } = session();
    const s = stateView(t, cookie);
    if (headers.get("If-None-Match") === s.etag) return new Response(null, { status: 304 });
    return json(200, s, { ETag: s.etag });
  }

  if (method === "GET" && path === "/api/s/menu") {
    const { t } = session();
    return json(200, menuView(t));
  }

  if (method === "POST" && path === "/api/s/cart") {
    const { t, cookie } = activeSession();
    const b = body as {
      menuItemId: string;
      quantity: number;
      removedIngredientIds?: string[];
      addedIngredientIds?: string[];
      noteIds?: string[];
    };
    const item = t.menu.items.find((i) => i.id === b.menuItemId);
    if (!item) throw new MockFail("not_found", 404);
    const removedIds = b.removedIngredientIds ?? [];
    const addedIds = b.addedIngredientIds ?? [];
    const noteIds = b.noteIds ?? [];
    const varies = removedIds.length + addedIds.length + noteIds.length > 0;
    if (varies && (!t.settings.allowVariations || !item.allowsVariations)) {
      throw new MockFail("variations_disabled", 403);
    }
    const key = (l: MockCartLine) =>
      [l.menuItemId, l.deviceId, [...l.removedIds].sort(), [...l.addedIds].sort(), [...l.noteIds].sort()].join("|");
    const fresh: MockCartLine = {
      lineId: uuid(),
      menuItemId: item.id,
      quantity: b.quantity,
      removedIds,
      addedIds,
      noteIds,
      deviceId: cookie.deviceId,
    };
    const existing = t.cart.find((l) => key(l) === key(fresh));
    const line = existing ?? fresh;
    if (existing) existing.quantity = Math.min(20, existing.quantity + b.quantity);
    else t.cart.push(fresh);
    save(t);
    return json(200, cartView(t, cookie.deviceId).find((l) => l.lineId === line.lineId));
  }

  const cartMatch = path.match(/^\/api\/s\/cart\/([^/]+)$/);
  if (cartMatch && (method === "PATCH" || method === "DELETE")) {
    const { t, cookie } = activeSession();
    const id = decodeURIComponent(cartMatch[1]);
    const line = t.cart.find((l) => l.lineId === id);
    if (!line) throw new MockFail("not_found", 404);
    const q = method === "DELETE" ? 0 : (body as { quantity: number }).quantity;
    if (q <= 0) {
      t.cart = t.cart.filter((l) => l.lineId !== id);
      save(t);
      return new Response(null, { status: 204 });
    }
    line.quantity = Math.min(20, q);
    save(t);
    return json(200, cartView(t, cookie.deviceId).find((l) => l.lineId === id));
  }

  if (method === "POST" && path === "/api/s/rounds") {
    const { t } = activeSession();
    if (t.cart.length === 0) throw new MockFail("invalid", 400);
    const recent = t.rounds.filter((r) => Date.now() - Date.parse(r.createdAt) < 60_000).length;
    if (recent >= 3) throw new MockFail("rate_limited", 429);
    const createdAt = now();
    const lines = t.cart.map((l) => ({
      ...l,
      name: t.menu.items.find((i) => i.id === l.menuItemId)?.name ?? "?",
    }));
    const view: RoundView = {
      roundId: uuid(),
      status: "pending",
      createdAt,
      lines: lines.map((l) => ({ lineId: l.lineId, name: l.name, quantity: l.quantity, status: "pending" })),
    };
    t.rounds.push({ roundId: view.roundId, createdAt, lines, view });
    t.cart = [];
    save(t);
    return json(200, view);
  }

  if (method === "POST" && path === "/api/s/payments") {
    const { t, cookie } = activeSession();
    const b = body as { mode: "full" | "items" | "even"; itemIds?: string[]; shares?: number };
    if (!t.settings.payModes[b.mode]) throw new MockFail("payment_mode_disabled", 403);
    const locked = new Set(
      t.payments
        .filter((p) => ["created", "pending", "succeeded"].includes(p.view.status))
        .flatMap((p) => p.view.itemIds),
    );
    const { order, lines, payments } = t.bill;
    let amountCents = 0;
    let itemIds: string[] = [];
    if (b.mode === "full") amountCents = Math.max(0, remainingBalanceCents(order, payments));
    if (b.mode === "items") {
      itemIds = b.itemIds ?? [];
      if (itemIds.some((id) => locked.has(id))) throw new MockFail("items_locked", 409);
      amountCents = previewItemsPaymentCents(order, lines, payments, itemIds);
    }
    if (b.mode === "even") {
      amountCents = previewEvenShareCents(order, payments, evenSharesLeft(payments, b.shares ?? 2));
    }
    if (amountCents <= 0) throw new MockFail("nothing_to_pay", 409);
    const view: PaymentView = {
      paymentId: uuid(),
      mode: b.mode,
      status: "pending",
      amountCents,
      itemIds,
      deviceId: cookie.deviceId,
      createdAt: now(),
    };
    t.payments.push({ view, shares: b.shares });
    save(t);
    return json(200, {
      paymentId: view.paymentId,
      amountCents,
      redirectUrl: `/t/${t.qrToken}/conto?pagamento=${view.paymentId}`,
    });
  }

  const payMatch = path.match(/^\/api\/s\/payments\/([^/]+)$/);
  if (payMatch && method === "GET") {
    const { t } = session();
    const p = t.payments.find((x) => x.view.paymentId === decodeURIComponent(payMatch[1]));
    if (!p) throw new MockFail("not_found", 404);
    return json(200, p.view);
  }

  throw new MockFail("not_found", 404);
}

export async function mockFetch(input: string, init: RequestInit): Promise<Response> {
  await new Promise((r) => setTimeout(r, LATENCY_MS));
  const method = (init.method ?? "GET").toUpperCase();
  const body = typeof init.body === "string" ? JSON.parse(init.body) : undefined;
  try {
    return route(method, input, body, new Headers(init.headers));
  } catch (e) {
    if (e instanceof MockFail) {
      return json(e.status, { error: { code: e.code, message: `mock: ${e.code}` } });
    }
    console.error("[tavola mock]", e);
    return json(500, { error: { code: "invalid", message: String(e) } });
  }
}
