"use client";

import { useCallback, useEffect } from "react";
import { create } from "zustand";
import {
  buildUiTestRecord,
  type UiTestEvent,
} from "@/lib/ui-test/record";
import { type UiVariant, useUiVariant } from "./variant-store";

export type { UiTestEvent } from "@/lib/ui-test/record";

const DEVICE_KEY = "rms-ui-device";

function deviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = Math.random().toString(36).slice(2, 10);
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "unknown";
  }
}

/** The round being taken. Lives outside the screen component on purpose:
 *  switching variant mounts a different screen, and the round must survive
 *  that (and be flagged `switched`) instead of silently restarting. */
interface Run {
  table: string | null;
  startedAt: number;
  events: UiTestEvent[];
  variants: UiVariant[];
}

const useRunStore = create<{ run: Run | null }>(() => ({ run: null }));

function sameTable(run: Run | null, table: string | null): run is Run {
  return !!run && run.table === table;
}

/**
 * Times one round on the order screen, from opening it to a successful send,
 * and counts a few signals of friction. Every variant calls it at the same
 * points (see the plan), so the numbers compare like with like. Fire and
 * forget: a failed log write never gets in the way of service.
 */
export function useUiTestRun(screen: "order", table: string | null) {
  const variant = useUiVariant();

  // join the round for this table if one is open (a variant switch remounts
  // the screen), otherwise start one; note every variant it is taken in
  useEffect(() => {
    // the table name arrives with the menu data; until then (and for
    // take-aways, which are not part of the test) there is nothing to time
    if (table === null) return;
    const { run } = useRunStore.getState();
    // only a variant switch joins the open round; reopening the screen in the
    // same variant (back to the table and in again) is a new round
    if (sameTable(run, table) && run.variants.at(-1) !== variant) {
      useRunStore.setState({
        run: { ...run, variants: [...run.variants, variant] },
      });
    } else {
      useRunStore.setState({
        run: { table, startedAt: Date.now(), events: [], variants: [variant] },
      });
    }
  }, [table, variant]);

  const mark = useCallback(
    (e: UiTestEvent) => {
      const { run } = useRunStore.getState();
      if (!sameTable(run, table)) return;
      if (e === "search" && run.events.includes("search")) return;
      useRunStore.setState({ run: { ...run, events: [...run.events, e] } });
    },
    [table],
  );

  const finish = useCallback(
    (lineCount: number) => {
      const { run } = useRunStore.getState();
      const now = Date.now();
      const record = buildUiTestRecord({
        variant,
        device: deviceId(),
        table,
        startedAt: sameTable(run, table) ? run.startedAt : now,
        sentAt: now,
        lines: lineCount,
        events: sameTable(run, table) ? run.events : [],
        switched: sameTable(run, table) ? run.variants.length > 1 : false,
      });
      void fetch("/api/ui-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...record, screen }),
        keepalive: true,
      }).catch(() => {});
      // a new round starts right away if the waiter stays on the screen
      useRunStore.setState({
        run: { table, startedAt: now, events: [], variants: [variant] },
      });
    },
    [variant, table, screen],
  );

  return { mark, finish };
}
