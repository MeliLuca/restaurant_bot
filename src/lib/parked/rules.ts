// Ordine in pausa: the pure decisions (what to park, what was lost, when to
// resume). No store, no network — see sync.ts for who calls them.
import type { Database } from "@/lib/database.types";
import { calcTotals, unitPriceWithModifiers } from "@/lib/money";
import { MOBILE_ROOT } from "@/lib/mobile-route";
import type { TicketLine } from "@/stores/ticket-store";

export type ParkedOrder = Omit<
  Database["public"]["Tables"]["parked_orders"]["Row"],
  "lines"
> & { lines: TicketLine[] };

export const tableKey = (tableId: string, subtable: string | null) =>
  `t:${tableId}:${subtable ?? ""}`;
export const takeawayKey = (orderId: string) => `ta:${orderId}`;

/** The ticket-store targetKey this row belongs to */
export function keyOfParked(p: ParkedOrder): string {
  return p.order_id
    ? takeawayKey(p.order_id)
    : tableKey(p.table_id!, p.subtable);
}

/** The target a phone order screen is for; null on every other page. The till
 * (/pos) names no target in its URL. */
export function routeTarget(pathname: string, search: string): string | null {
  const [root, kind, id, leaf, extra] = pathname.split("/").slice(1);
  if (`/${root}` !== MOBILE_ROOT || leaf !== "order" || extra) return null;
  if (kind === "t") {
    return tableKey(id, new URLSearchParams(search).get("s"));
  }
  return kind === "ta" ? takeawayKey(id) : null;
}

/** Unsent lines left behind: everything but the ticket being worked on */
export function targetsToPark(
  unsent: string[],
  currentKey: string | null,
  pathname: string,
  search: string,
): string[] {
  // the URL's target is spared too: the store takes a moment to follow it,
  // and a just-resumed order must not be parked again on arrival
  const here = routeTarget(pathname, search);
  const working = pathname === "/pos" ? currentKey : here;
  return unsent.filter((k) => k !== working);
}

/**
 * Claims this device no longer holds. A row naming another device settles it
 * at once; a row that is missing or unclaimed only counts when the fetch
 * started after our own last write, or a slow refetch would wipe lines we
 * just saved.
 */
export function lostClaims(
  claims: Record<string, string>,
  rows: ParkedOrder[],
  device: string,
  fetchStartedAt: number,
  lastWriteAt: Record<string, number>,
): string[] {
  return Object.entries(claims)
    .filter(([key, id]) => {
      const row = rows.find((r) => r.id === id);
      if (row?.claimed_by === device) return false;
      if (row?.claimed_by) return true;
      return fetchStartedAt > (lastWriteAt[key] ?? 0);
    })
    .map(([key]) => key);
}

/** Looking never resumes: only adding a dish, or landing on the phone's order
 * screen for it. Someone else's row is taken only by hand. */
export function shouldResume({
  row,
  device,
  hasLocalLines,
  arrivedOnPhoneOrder,
}: {
  row: ParkedOrder | null;
  device: string;
  hasLocalLines: boolean;
  arrivedOnPhoneOrder: boolean;
}): boolean {
  if (!row || (row.claimed_by && row.claimed_by !== device)) return false;
  return hasLocalLines || arrivedOnPhoneOrder;
}

export function parkedTotal(p: ParkedOrder): number {
  return calcTotals(
    p.lines.map((l) => ({
      unitPrice: unitPriceWithModifiers(l.unitPrice, l.modifiers),
      quantity: l.quantity,
    })),
  ).total;
}
