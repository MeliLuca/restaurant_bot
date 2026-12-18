import { getSupabase } from "@/lib/supabase/client";
import { useAuthStore } from "@/stores/auth-store";
import type { TicketLine } from "@/stores/ticket-store";
import { deviceId } from "./device-id";
import type { ParkedOrder } from "./rules";

const asRow = (r: unknown) => r as ParkedOrder;
const me = () => useAuthStore.getState().user;

export async function fetchParked(): Promise<ParkedOrder[]> {
  const { data, error } = await getSupabase()
    .from("parked_orders")
    .select("*")
    .order("parked_at");
  if (error) throw new Error(error.message);
  return data.map(asRow);
}

/** `keep`: a checkpoint of lines still being edited here (the claim stays) */
export async function parkOrder(
  key: string,
  lines: TicketLine[],
  covers: number | null,
  keep: boolean,
): Promise<ParkedOrder> {
  const [kind, id, subtable] = splitKey(key);
  const { data, error } = await getSupabase().rpc("park_order", {
    p_table: kind === "t" ? id : null,
    p_sub: subtable,
    p_order: kind === "ta" ? id : null,
    p_lines: lines,
    p_covers: covers,
    p_by: me()?.id ?? null,
    p_device: deviceId(),
    p_name: me()?.name ?? null,
    p_keep: keep,
  });
  if (error) throw new Error(error.message);
  return asRow(data);
}

/** Subtable labels are free text and may hold ":" themselves */
function splitKey(key: string): [string, string, string | null] {
  const [kind, id, ...rest] = key.split(":");
  return [kind, id, rest.join(":") || null];
}

/** null: another device holds it and `force` was not asked */
export async function claimParked(
  id: string,
  force: boolean,
): Promise<ParkedOrder | null> {
  const { data, error } = await getSupabase().rpc("claim_parked_order", {
    p_id: id,
    p_device: deviceId(),
    p_name: me()?.name ?? null,
    p_force: force,
  });
  if (error) throw new Error(error.message);
  return data[0] ? asRow(data[0]) : null;
}

/** Take the row before sending: one statement, so only one device can */
export async function consumeParked(id: string): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from("parked_orders")
    .delete()
    .eq("id", id)
    .eq("claimed_by", deviceId())
    .select("id");
  if (error) throw new Error(error.message);
  return data.length > 0;
}

export async function discardParked(id: string): Promise<void> {
  const { error } = await getSupabase().rpc("discard_parked", { p_id: id });
  if (error) throw new Error(error.message);
}

/** Every parked row of a table: "Elimina ordini tavolo" */
export async function deleteTableParked(tableId: string): Promise<void> {
  const { error } = await getSupabase()
    .from("parked_orders")
    .delete()
    .eq("table_id", tableId);
  if (error) throw new Error(error.message);
}
