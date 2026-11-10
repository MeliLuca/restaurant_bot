import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
