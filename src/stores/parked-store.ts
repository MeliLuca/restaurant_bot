"use client";

import { useEffect } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { fetchParked } from "@/lib/parked/api";
import type { ParkedOrder } from "@/lib/parked/rules";
import { getSupabase } from "@/lib/supabase/client";

const POLL_INTERVAL_MS = 15_000;
const REFRESH_DEBOUNCE_MS = 400;

interface ParkedState {
  rows: ParkedOrder[];
  /** False until the first fetch: "no row" means nothing before then */
  loaded: boolean;
  /** When the fetch that produced `rows` began (see lostClaims) */
  fetchStartedAt: number;
  refresh: () => Promise<void>;
  /** A write's own answer, so the screen does not wait for the echo */
  put: (row: ParkedOrder) => void;
  remove: (id: string) => void;
}

let latestFetch = 0;

export const useParkedStore = create<ParkedState>((set) => ({
  rows: [],
  loaded: false,
  fetchStartedAt: 0,
  refresh: async () => {
    const startedAt = Date.now();
    latestFetch = startedAt;
    try {
      const rows = await fetchParked();
      // an older answer arriving late must not undo a newer one
      if (startedAt < latestFetch) return;
      set({ rows, loaded: true, fetchStartedAt: startedAt });
    } catch {
      // keep what we have; the poll or the next event retries
    }
  },
  put: (row) =>
    set((s) => ({ rows: [...s.rows.filter((r) => r.id !== row.id), row] })),
  remove: (id) => set((s) => ({ rows: s.rows.filter((r) => r.id !== id) })),
}));

let users = 0;
let stop: (() => void) | null = null;

/** One channel and one poll, however many screens are looking */
function start(): () => void {
  const refresh = () => void useParkedStore.getState().refresh();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let up = false;
  const channel: RealtimeChannel = getSupabase()
    .channel(`parked-${Math.random().toString(36).slice(2)}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "parked_orders" },
      () => {
        if (timer) clearTimeout(timer);
        timer = setTimeout(refresh, REFRESH_DEBOUNCE_MS);
      },
    )
    .subscribe((status) => {
      up = status === "SUBSCRIBED";
    });
  const poll = setInterval(() => {
    // also until the first fetch lands: covers prompt and resume wait on it
    const stale = !up || !useParkedStore.getState().loaded;
    if (stale && document.visibilityState === "visible") refresh();
  }, POLL_INTERVAL_MS);
  const onVisible = () => {
    if (document.visibilityState === "visible") refresh();
  };
  document.addEventListener("visibilitychange", onVisible);
  refresh();
  return () => {
    if (timer) clearTimeout(timer);
    clearInterval(poll);
    document.removeEventListener("visibilitychange", onVisible);
    void getSupabase().removeChannel(channel);
  };
}

export function useParkedOrders(): { rows: ParkedOrder[]; loaded: boolean } {
  const rows = useParkedStore((s) => s.rows);
  const loaded = useParkedStore((s) => s.loaded);
  useEffect(() => {
    if (users++ === 0) stop = start();
    return () => {
      if (--users === 0) {
        stop?.();
        stop = null;
      }
    };
  }, []);
  return { rows, loaded };
}

/** Asked right after a table's bills are gone: a parked order still holds it,
 * so there is no dirty/available question to put */
export async function tableHasParked(tableId: string): Promise<boolean> {
  await useParkedStore.getState().refresh();
  return useParkedStore.getState().rows.some((r) => r.table_id === tableId);
}
