import { createHash } from "node:crypto";
import {
  AddCartLineBody,
  CreatePaymentBody,
  JoinBody,
  MAX_DEVICES_PER_SESSION,
  MAX_ROUNDS_PER_MINUTE,
  UpdateCartLineBody,
  Uuid,
  type JoinResponse,
  type RejectReason,
  type RoundView,
  type StateResponse,
} from "@rms/qr-contracts";
import { addLine, cartRows, deviceLabels, lineView, validateLine, type CartLineRow } from "../cart";
import { identityFromRequest, setCookieHeader } from "../cookie";
import { db, uuids, type Db } from "../db";
import { loadGuest, lockActiveSession, type SessionRow } from "../guest-auth";
import { ApiError, clientIp, handle, json, noContent, parseWith, readJson } from "../http";
import {
  createPayment,
  effectiveBill,
  expireStalePayments,
  getPayment,
  paymentView,
  sessionBill,
  sessionPayments,
} from "../payments/service";
import { hit, LIMITS } from "../rate-limit";
import { getMenu, guestMenuJson, requireModule, restaurantOnline } from "../snapshots";

const writeLimit = (req: Request, sql: Db = db()) => hit(`ip:${clientIp(req)}:write`, LIMITS.write, sql);

function uuidParam(v: string): string {
  if (!Uuid.safeParse(v).success) throw new ApiError("not_found", "Non trovato");
  return v.toLowerCase();
}

// --- join ----------------------------------------------------------------------

export function join(req: Request): Promise<Response> {
  return handle(async () => {
    const sql = db();
    await hit(`ip:${clientIp(req)}:join`, LIMITS.join, sql);
    const body = parseWith(JoinBody, await readJson(req));
    await requireModule(sql);

    const result = await sql.begin(async (tx) => {
      const [session] = await tx<SessionRow[]>`
        select * from table_sessions where qr_token = ${body.qrToken} and status = 'active'
        for update`;
      if (!session) {
        const [closed] = await tx`select 1 from table_sessions where qr_token = ${body.qrToken} limit 1`;
        throw closed
          ? new ApiError("session_closed", "Tavolo chiuso, chiedi al personale")
          : new ApiError("not_found", "Tavolo non trovato, chiedi al personale");
      }

      // same phone coming back to the same seating keeps its device
      const prev = identityFromRequest(req);
      if (prev && prev.sessionId === session.id) {
        const [d] = await tx<{ id: string; label: string }[]>`
          update devices set last_seen_at = now(),
            label = coalesce(${body.deviceName ?? null}, label)
          where id = ${prev.deviceId} and session_id = ${session.id}
          returning id, label`;
        if (d) return { session, device: d };
      }

      const devices = await tx<{ label: string }[]>`
        select label from devices where session_id = ${session.id}`;
      if (devices.length >= MAX_DEVICES_PER_SESSION) {
        throw new ApiError("too_many_devices", "Troppi telefoni collegati a questo tavolo");
      }
      const n =
        Math.max(
          devices.length,
          ...devices.map((d) => Number(/^Telefono (\d+)$/.exec(d.label)?.[1] ?? 0)),
        ) + 1;
      const label = body.deviceName ?? `Telefono ${n}`;
      const [d] = await tx<{ id: string; label: string }[]>`
        insert into devices (session_id, label) values (${session.id}, ${label})
        returning id, label`;
      return { session, device: d! };
    });

    const out: JoinResponse = {
      sessionId: result.session.id,
      deviceId: result.device.id,
      deviceLabel: result.device.label,
      tableLabel: result.session.table_label,
    };
    return json(out, 200, {
      "set-cookie": setCookieHeader({ sessionId: result.session.id, deviceId: result.device.id }),
    });
  });
}

// --- state ---------------------------------------------------------------------

interface RoundRow {
  id: string;
  status: RoundView["status"];
  reason: RejectReason | null;
  created_at: Date;
}
interface RoundLineRow {
  id: string;
  round_id: string;
  name: string;
  quantity: number;
  status: RoundView["status"];
  reason: RejectReason | null;
}

async function roundViews(sessionId: string, sql: Db): Promise<RoundView[]> {
  const rounds = await sql<RoundRow[]>`
    select id, status, reason, created_at from rounds
    where session_id = ${sessionId} order by created_at, id`;
  if (rounds.length === 0) return [];
  const lines = await sql<RoundLineRow[]>`
    select l.id, l.round_id, l.name, l.quantity, l.status, l.reason
    from round_lines l join rounds r on r.id = l.round_id
    where r.session_id = ${sessionId} order by l.name, l.id`;
  return rounds.map((r) => ({
    roundId: r.id,
    status: r.status,
    ...(r.reason ? { reason: r.reason } : {}),
    createdAt: r.created_at.toISOString(),
    lines: lines
      .filter((l) => l.round_id === r.id)
      .map((l) => ({
        lineId: l.id,
        name: l.name,
        quantity: l.quantity,
        status: l.status,
        ...(l.reason ? { reason: l.reason } : {}),
      })),
  }));
}

function etagOf(body: Omit<StateResponse, "etag">): string {
  return `W/"${createHash("sha1").update(JSON.stringify(body)).digest("base64url")}"`;
}

/**
 * The one polled endpoint. A closed session still answers 200 with
 * session.status "closed" and nothing else of the table (no cart, no bill),
 * so the phone can switch to "Tavolo chiuso" without an error path.
 */
export function state(req: Request): Promise<Response> {
  return handle(async () => {
    const sql = db();
    const guest = await loadGuest(req, { allowClosed: true, sql });
    const { settings, menu } = await requireModule(sql);
    const s = guest.session;
    const closed = s.status !== "active";

    let cart: StateResponse["cart"] = [];
    let rounds: RoundView[] = [];
    let bill: StateResponse["bill"] = null;
    let lockedItemIds: string[] = [];
    let payments: StateResponse["payments"] = [];

    if (!closed) {
      await expireStalePayments(s.id, sql);
      const [labels, rows, rv, billRow, payRows] = await Promise.all([
        deviceLabels(s.id, sql),
        cartRows(s.id, sql),
        roundViews(s.id, sql),
        sessionBill(s.id, sql),
        sessionPayments(s.id, sql),
        sql`update devices set last_seen_at = now()
            where id = ${guest.device.id} and last_seen_at < now() - interval '30 seconds'`,
      ]);
      cart = rows.map((r) => lineView(r, labels, guest.device.id, menu));
      rounds = rv;
      bill = billRow?.data ?? null;
      payments = payRows.map(paymentView);
      lockedItemIds = billRow ? effectiveBill(billRow, payRows).lockedItemIds : [];
    }

    const body: Omit<StateResponse, "etag"> = {
      session: {
        sessionId: s.id,
        tableLabel: s.table_label,
        status: closed ? "closed" : "active",
        covers: s.covers,
      },
      settings,
      menuVersion: menu.snapshot.version,
      me: { deviceId: guest.device.id, label: guest.device.label },
      cart,
      rounds,
      bill,
      lockedItemIds,
      payments,
      restaurantOnline: await restaurantOnline(sql),
    };
    const etag = etagOf(body);
    if (req.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: { etag, "cache-control": "no-store" } });
    }
    return json({ etag, ...body } satisfies StateResponse, 200, { etag });
  });
}

// --- menu ----------------------------------------------------------------------

export function menu(req: Request): Promise<Response> {
  return handle(async () => {
    const sql = db();
    await loadGuest(req, { sql });
    const { settings, menu } = await requireModule(sql);
    const etag = `W/"${menu.snapshot.version}:${settings.allowVariations ? 1 : 0}"`;
    if (req.headers.get("if-none-match") === etag) {
      return new Response(null, { status: 304, headers: { etag, "cache-control": "no-store" } });
    }
    return new Response(guestMenuJson(menu, settings.allowVariations), {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", etag },
    });
  });
}

// --- cart ----------------------------------------------------------------------

async function viewOf(row: CartLineRow, me: string, sql: Db) {
  const menu = (await getMenu(sql))!;
  return lineView(row, await deviceLabels(row.session_id, sql), me, menu);
}

export function addCartLine(req: Request): Promise<Response> {
  return handle(async () => {
    const sql = db();
    const guest = await loadGuest(req, { sql });
    await writeLimit(req, sql);
    const { settings, menu } = await requireModule(sql);
    const body = parseWith(AddCartLineBody, await readJson(req));
    const line = validateLine(body, menu, settings);
    const row = await sql.begin(async (tx) => {
      await lockActiveSession(tx, guest.session.id);
      return addLine(tx, guest.session.id, guest.device.id, line, body.quantity);
    });
    return json(await viewOf(row, guest.device.id, sql));
  });
}

export function updateCartLine(req: Request, lineId: string): Promise<Response> {
  return handle(async () => {
    const sql = db();
    const guest = await loadGuest(req, { sql });
    await writeLimit(req, sql);
    await requireModule(sql);
    const id = uuidParam(lineId);
    const body = parseWith(UpdateCartLineBody, await readJson(req));
    if (body.quantity === 0) {
      const r = await sql`delete from cart_lines where id = ${id} and session_id = ${guest.session.id}`;
      if (r.count === 0) throw new ApiError("not_found", "Riga non trovata");
      return noContent();
    }
    const [row] = await sql<CartLineRow[]>`
      update cart_lines set quantity = ${body.quantity}, updated_at = now()
      where id = ${id} and session_id = ${guest.session.id} returning *`;
    if (!row) throw new ApiError("not_found", "Riga non trovata");
    return json(await viewOf(row, guest.device.id, sql));
  });
}

export function deleteCartLine(req: Request, lineId: string): Promise<Response> {
  return handle(async () => {
    const sql = db();
    const guest = await loadGuest(req, { sql });
    await writeLimit(req, sql);
    await requireModule(sql);
    const id = uuidParam(lineId);
    const r = await sql`delete from cart_lines where id = ${id} and session_id = ${guest.session.id}`;
    if (r.count === 0) throw new ApiError("not_found", "Riga non trovata");
    return noContent();
  });
}

// --- rounds --------------------------------------------------------------------

/** The whole cart becomes one pending round and the cart empties, atomically. */
export function sendRound(req: Request): Promise<Response> {
  return handle(async () => {
    const sql = db();
    const guest = await loadGuest(req, { sql });
    await writeLimit(req, sql);
    const { menu } = await requireModule(sql);

    const roundId = await sql.begin(async (tx) => {
      const session = await lockActiveSession(tx, guest.session.id);
      const [recent] = await tx<{ n: number }[]>`
        select count(*)::int as n from rounds
        where session_id = ${session.id} and created_at > now() - interval '1 minute'`;
      if (recent!.n >= MAX_ROUNDS_PER_MINUTE) {
        throw new ApiError("rate_limited", "Hai già inviato da poco, aspetta un momento", { "retry-after": "60" });
      }
      const rows = await tx<CartLineRow[]>`
        select * from cart_lines where session_id = ${session.id} order by created_at, id for update`;
      if (rows.length === 0) throw new ApiError("invalid", "Il carrello è vuoto");
      const labels = await deviceLabels(session.id, tx);
      const [round] = await tx<{ id: string }[]>`
        insert into rounds (session_id, device_id) values (${session.id}, ${guest.device.id})
        returning id`;
      for (const r of rows) {
        await tx`
          insert into round_lines (id, round_id, menu_item_id, name, quantity,
            removed_ingredient_ids, added_ingredient_ids, note_ids, added_by)
          values (${r.id}, ${round!.id}, ${r.menu_item_id},
            ${menu.items.get(r.menu_item_id)?.name ?? "Piatto non più disponibile"}, ${r.quantity},
            ${uuids(tx, r.removed_ingredient_ids)}, ${uuids(tx, r.added_ingredient_ids)}, ${uuids(tx, r.note_ids)},
            ${(labels.get(r.device_id) ?? "?").slice(0, 40)})`;
      }
      await tx`delete from cart_lines where session_id = ${session.id}`;
      return round!.id;
    });

    const view = (await roundViews(guest.session.id, sql)).find((r) => r.roundId === roundId)!;
    return json(view);
  });
}

// --- payments ------------------------------------------------------------------

export function startPayment(req: Request): Promise<Response> {
  return handle(async () => {
    const sql = db();
    const guest = await loadGuest(req, { sql });
    await writeLimit(req, sql);
    const body = parseWith(CreatePaymentBody, await readJson(req));
    return json(await createPayment(guest, body));
  });
}

/** Read-only, so it also answers for a session closed meanwhile (the return
 * page may be polling while staff checks the table out). */
export function paymentStatus(req: Request, paymentId: string): Promise<Response> {
  return handle(async () => {
    const guest = await loadGuest(req, { allowClosed: true });
    return json(await getPayment(guest, uuidParam(paymentId)));
  });
}
