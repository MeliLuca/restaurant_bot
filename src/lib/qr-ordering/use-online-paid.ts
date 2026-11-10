"use client";

import { useEffect, useMemo, useState } from "react";
import type { Order } from "@/lib/database.types";
import { fetchOnlinePaidOrderIds } from "./staff-api";

/** Online payments arrive from the bridge, not from this screen: re-read now and then */
const REFRESH_MS = 15_000;

/**
 * Tables whose open check has been (partly) paid online — the "Pagato online"
 * badge in Sala. Re-read whenever the open orders change (a payment rewrites
 * the order's totals, which the floor's realtime feed picks up) and every
 * 15 s as a fallback.
 */
export function useOnlinePaidTables(openOrders: Order[]): Set<string> {
  const [paidOrderIds, setPaidOrderIds] = useState<Set<string>>(new Set());
  // a stable key so an identical refetch of the floor doesn't re-query
  const key = openOrders
    .filter((o) => o.table_id)
    .map((o) => `${o.id}:${o.total}`)
    .sort()
    .join(",");

  useEffect(() => {
    let alive = true;
    const ids = key ? key.split(",").map((k) => k.split(":")[0]) : [];
    const load = () =>
      fetchOnlinePaidOrderIds(ids)
        .then((s) => alive && setPaidOrderIds(s))
        .catch(() => {
          // a badge is a courtesy; the bill itself shows the payment
        });
    void load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [key]);

  return useMemo(() => {
    const tables = new Set<string>();
    for (const o of openOrders) {
      if (o.table_id && paidOrderIds.has(o.id)) tables.add(o.table_id);
    }
    return tables;
  }, [openOrders, paidOrderIds]);
}
