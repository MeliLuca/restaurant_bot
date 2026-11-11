import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PaymentLock } from "@rms/qr-contracts";
import type { Database } from "@/lib/database.types";
import { errorMessage } from "./util";

export type Sb = SupabaseClient<Database>;

class NoWebSocket {
  constructor() {
    throw new Error("realtime is not used by the bridge");
  }
}

/** Local Supabase with the service key (no browser, no session, no realtime). */
export function createLocalClient(url: string, serviceKey: string): Sb {
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    // Node 18 has no WebSocket and the bridge never subscribes: a stub keeps
    // supabase-js from refusing to start (also under vitest, without run.cjs)
    realtime: { transport: NoWebSocket as never },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

/** qr_bridge_status: what Settings → Ordini QR shows as "ponte online". */
export async function writeBridgeStatus(
  sb: Sb,
  status: { contacted: boolean; error: string | null },
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await sb
    .from("qr_bridge_status")
    .update({
      ...(status.contacted ? { last_contact_at: now } : {}),
      last_error: status.error ? status.error.slice(0, 1000) : null,
      updated_at: now,
    })
    .eq("id", true);
  if (error) console.error("[bridge] cannot write qr_bridge_status:", errorMessage(error));
}

/**
 * Replace the local copy of the guest app's payment locks with `locks` (the
 * full set). Rows expire on their own (locked_until), so a bridge that stops
 * never leaves the till blocked for longer than a lock lasts.
 */
export async function writePaymentLocks(sb: Sb, locks: PaymentLock[]): Promise<void> {
  const keep = locks.map((l) => l.orderId);
  const del = sb.from("qr_payment_locks").delete();
  const { error: delError } = keep.length
    ? await del.not("order_id", "in", `(${keep.join(",")})`)
    : await del.not("order_id", "is", null);
  if (delError) throw new Error(delError.message);
  if (!locks.length) return;
  const now = new Date().toISOString();
  const { error } = await sb.from("qr_payment_locks").upsert(
    locks.map((l) => ({
      order_id: l.orderId,
      item_ids: l.itemIds,
      whole_bill: l.wholeBill,
      locked_until: l.until,
      updated_at: now,
    })),
  );
  if (error) throw new Error(error.message);
}
