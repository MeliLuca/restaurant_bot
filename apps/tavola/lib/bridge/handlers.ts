import {
  AckBody,
  PushBillsBody,
  PushMenuBody,
  PushSessionsBody,
  PushSettingsBody,
  type PaymentRecord,
  type PaymentLock,
  type PullResponse,
  type Round,
} from "@rms/qr-contracts";
import { db, uuids, type Db } from "../db";
import type { SessionRow } from "../guest-auth";
import { ApiError, handle, json, parseWith } from "../http";
import { pruneRateLimits } from "../rate-limit";
import { verifyBridgeRequest } from "./auth";

// /api/bridge/* — called only by the restaurant bridge. All idempotent:
// re-sending the same body changes nothing.

const OK = { ok: true } as const;
/** a payment the bridge could not record is offered again after this */
const RECORD_RETRY_SECONDS = 60;
const PULL_ROUNDS = 20;
const PULL_PAYMENTS = 50;

async function heartbeat(sql: Db): Promise<void> {
  await sql`
    insert into bridge_heartbeat (id, last_seen_at) values (true, now())
    on conflict (id) do update set last_seen_at = now()`;
}

function bridge(req: Request, fn: (body: unknown, sql: Db) => Promise<Response>): Promise<Response> {
  return handle(async () => {
    const body = await verifyBridgeRequest(req);
    const sql = db();
    await heartbeat(sql);
    return fn(body, sql);
  });
}

export function pushSettings(req: Request): Promise<Response> {
  return bridge(req, async (raw, sql) => {
    const s = parseWith(PushSettingsBody, raw);
    await sql`
      insert into settings_snapshot (id, data, received_at) values (true, ${sql.json(s)}, now())
      on conflict (id) do update set data = excluded.data, received_at = now()`;
    return json(OK);
  });
}

export function pushMenu(req: Request): Promise<Response> {
  return bridge(req, async (raw, sql) => {
    const m = parseWith(PushMenuBody, raw);
    await sql`
      insert into menu_snapshot (id, version, data, received_at)
      values (true, ${m.version}, ${sql.json(m)}, now())
      on conflict (id) do update set version = excluded.version, data = excluded.data,
        received_at = now()
      where menu_snapshot.version is distinct from excluded.version`;
    return json(OK);
  });
}

/**
 * Reconcile the FULL open-table list: a token missing from it closes its
 * session; a token whose order changed closes the old session and opens a new
 * one. An order seen again (table move, or a glitch that dropped it for a
 * cycle) gets its own session back, with its cart and phones.
 */
export function pushSessions(req: Request): Promise<Response> {
  return bridge(req, async (raw, sql) => {
    const { tables } = parseWith(PushSessionsBody, raw);
    const tokens = new Set(tables.map((t) => t.qrToken));
    const orders = new Set(tables.map((t) => t.orderId.toLowerCase()));
    if (tokens.size !== tables.length) throw new ApiError("invalid", "Duplicate qrToken");
    if (orders.size !== tables.length) throw new ApiError("invalid", "Duplicate orderId");

    const counts = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(7411)`;
      let opened = 0;
      let closed = 0;
      const closeActiveOnToken = async (token: string, keepOrder: string) => {
        const r = await tx`
          update table_sessions set status = 'closed', closed_at = now()
          where qr_token = ${token} and status = 'active' and order_id <> ${keepOrder}`;
        closed += r.count;
      };

      for (const t of tables) {
        const [existing] = await tx<SessionRow[]>`
          select * from table_sessions where order_id = ${t.orderId} for update`;
        await closeActiveOnToken(t.qrToken, t.orderId);
        if (!existing) {
          await tx`
            insert into table_sessions (qr_token, table_id, table_label, order_id, covers, opened_at)
            values (${t.qrToken}, ${t.tableId}, ${t.tableLabel}, ${t.orderId}, ${t.covers},
              ${t.openedAt})`;
          opened++;
          continue;
        }
        if (existing.status !== "active") opened++;
        // same table, new QR = staff regenerated it (a move changes the table
        // too): phones that joined with the old QR must scan the new one
        if (existing.table_id === t.tableId && existing.qr_token !== t.qrToken) {
          await tx`delete from devices where session_id = ${existing.id}`;
        }
        await tx`
          update table_sessions set qr_token = ${t.qrToken}, table_id = ${t.tableId},
            table_label = ${t.tableLabel}, covers = ${t.covers}, status = 'active', closed_at = null
          where id = ${existing.id}`;
      }

      const gone = await tx`
        update table_sessions set status = 'closed', closed_at = now()
        where status = 'active' and not (qr_token = any(${sql.array(Array.from(tokens), 25)}::text[]))`;
      closed += gone.count;
      return { opened, closed };
    });
    return json({ ok: true, ...counts });
  });
}

export function pushBills(req: Request): Promise<Response> {
  return bridge(req, async (raw, sql) => {
    const { bills } = parseWith(PushBillsBody, raw);
    for (const b of bills) {
      await sql`
        insert into bill_snapshots (session_id, version, data, received_at)
        select id, ${b.version}, ${sql.json(b)}, now() from table_sessions
        where order_id = ${b.orderId}
        on conflict (session_id) do update set version = excluded.version, data = excluded.data,
          received_at = now()
        where bill_snapshots.version is distinct from excluded.version`;
    }
    return json(OK);
  });
}

interface PendingRoundRow {
  id: string;
  session_id: string;
  qr_token: string;
  order_id: string;
  created_at: Date;
}
interface PendingLineRow {
  id: string;
  round_id: string;
  menu_item_id: string;
  quantity: number;
  removed_ingredient_ids: string[];
  added_ingredient_ids: string[];
  note_ids: string[];
  added_by: string;
}
interface ToRecordRow {
  id: string;
  order_id: string;
  mode: PaymentRecord["mode"];
  item_ids: string[];
  shares: number | null;
  amount_cents: number;
  provider: string;
  provider_ref: string;
  succeeded_at: Date;
}

/** One lock per order: items payments add their lines, full/even lock it all. */
function paymentLocks(
  rows: { order_id: string; mode: string; item_ids: string[]; locked_until: Date }[],
): PaymentLock[] {
  const byOrder = new Map<string, PaymentLock>();
  for (const r of rows) {
    const lock = byOrder.get(r.order_id) ?? {
      orderId: r.order_id,
      itemIds: [],
      wholeBill: false,
      until: r.locked_until.toISOString(),
    };
    if (r.mode === "items") lock.itemIds = Array.from(new Set([...lock.itemIds, ...r.item_ids])).sort();
    else lock.wholeBill = true;
    if (r.locked_until.toISOString() > lock.until) lock.until = r.locked_until.toISOString();
    byOrder.set(r.order_id, lock);
  }
  return Array.from(byOrder.values());
}

export function pull(req: Request): Promise<Response> {
  return bridge(req, async (_raw, sql) => {
    const rounds = await sql<PendingRoundRow[]>`
      select r.id, r.session_id, s.qr_token, s.order_id, r.created_at
      from rounds r join table_sessions s on s.id = r.session_id
      where r.status = 'pending' order by r.created_at, r.id limit ${PULL_ROUNDS}`;
    const lines = rounds.length
      ? await sql<PendingLineRow[]>`
          select * from round_lines
          where round_id = any(${uuids(sql, rounds.map((r) => r.id))}) order by id`
      : [];
    const payments = await sql<ToRecordRow[]>`
      select p.id, s.order_id, p.mode, p.item_ids, p.shares, p.amount_cents, p.provider,
        p.provider_ref, p.succeeded_at
      from payments p join table_sessions s on s.id = p.session_id
      where p.status = 'succeeded' and p.provider_ref is not null
        and (p.record_status is null
          or (p.record_status = 'failed'
            and p.recorded_at < now() - make_interval(secs => ${RECORD_RETRY_SECONDS})))
      order by p.succeeded_at, p.id limit ${PULL_PAYMENTS}`;
    const lockRows = await sql<{ order_id: string; mode: string; item_ids: string[]; locked_until: Date }[]>`
      select s.order_id, p.mode, p.item_ids, p.locked_until
      from payments p join table_sessions s on s.id = p.session_id
      where p.status in ('created', 'pending') and p.locked_until > now() and s.status = 'active'`;
    const [clock] = await sql<{ now: Date }[]>`select now() as now`;
    const now = clock!.now;
    if (Math.random() < 0.05) await pruneRateLimits(sql);

    const out: PullResponse = {
      rounds: rounds.map(
        (r): Round => ({
          roundId: r.id,
          sessionId: r.session_id,
          qrToken: r.qr_token,
          orderId: r.order_id,
          createdAt: r.created_at.toISOString(),
          lines: lines
            .filter((l) => l.round_id === r.id)
            .map((l) => ({
              lineId: l.id,
              menuItemId: l.menu_item_id,
              quantity: l.quantity,
              removedIngredientIds: l.removed_ingredient_ids,
              addedIngredientIds: l.added_ingredient_ids,
              noteIds: l.note_ids,
              addedBy: l.added_by,
            })),
        }),
      ),
      payments: payments.map(
        (p): PaymentRecord => ({
          paymentId: p.id,
          orderId: p.order_id,
          mode: p.mode,
          itemIds: p.mode === "items" ? p.item_ids : [],
          ...(p.mode === "even" && p.shares ? { shares: p.shares } : {}),
          amountCents: p.amount_cents,
          provider: p.provider,
          providerRef: p.provider_ref,
          succeededAt: p.succeeded_at.toISOString(),
        }),
      ),
      locks: paymentLocks(lockRows),
      serverTime: now.toISOString(),
    };
    return json(out);
  });
}

/**
 * Results of what the bridge applied. A round or payment already settled is
 * left alone, so a repeated ack is a no-op.
 */
export function ack(req: Request): Promise<Response> {
  return bridge(req, async (raw, sql) => {
    const body = parseWith(AckBody, raw);
    await sql.begin(async (tx) => {
      for (const r of body.rounds) {
        const [done] = await tx`
          update rounds set status = ${r.status}, reason = ${r.reason ?? null},
            printed = ${r.printed}, applied_at = ${r.appliedAt}
          where id = ${r.roundId} and status = 'pending' returning id`;
        if (!done) continue;
        for (const l of r.lines) {
          await tx`
            update round_lines set status = ${l.status}, reason = ${l.reason ?? null},
              order_item_id = ${l.orderItemId ?? null}
            where id = ${l.lineId} and round_id = ${r.roundId}`;
        }
        // a line the result does not mention must not stay "pending" forever
        await tx`
          update round_lines set status = 'rejected', reason = ${r.reason ?? "invalid"}
          where round_id = ${r.roundId} and status = 'pending'`;
      }
      for (const p of body.payments) {
        if (p.status === "failed") {
          await tx`
            update payments set record_status = 'failed', record_message = ${p.message ?? null},
              recorded_at = now()
            where id = ${p.paymentId} and status = 'succeeded'`;
        } else {
          await tx`
            update payments set status = 'recorded', record_status = ${p.status},
              record_message = ${p.message ?? null}, local_payment_id = ${p.localPaymentId ?? null},
              recorded_at = now()
            where id = ${p.paymentId} and status = 'succeeded'`;
        }
      }
    });
    return json(OK);
  });
}
