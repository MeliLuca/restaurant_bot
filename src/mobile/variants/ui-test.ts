"use client";

import { useCallback, useEffect } from "react";
import { create } from "zustand";
import {
  buildUiTestRecord,
  type UiTestEvent,
} from "@/lib/ui-test/record";
import { type UiVariant, useUiVariant } from "./variant-store";
import { type VarMode, useVarMode } from "./var-mode-store";

/** A quick fix is a correction this soon after a conversion */
const QUICK_FIX_MS = 10_000;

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
  /** V1/V2 versions seen in this round; more than one = switched */
  varModes: VarMode[];
  conversionMs: number;
  conversionPieces: number;
  conversionAvailable: number;
  partialConversions: number;
  /** the last conversion, watched for a quick fix */
  armed: { menuItemId: string; at: number } | null;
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
  const varMode = useVarMode();

  // join the round for this table if one is open (a variant switch remounts
  // the screen), otherwise start one; note every variant it is taken in
  useEffect(() => {
    // the table name arrives with the menu data; until then (and for
    // take-aways, which are not part of the test) there is nothing to time
    if (table === null) return;
    const { run } = useRunStore.getState();
    // only a variant (or V1/V2) switch joins the open round; reopening the
    // screen in the same variant (back to the table and in again) is a new
    // round
    const switchedNow =
      sameTable(run, table) &&
      (run.variants.at(-1) !== variant || run.varModes.at(-1) !== varMode);
    if (switchedNow) {
      useRunStore.setState({
        run: {
          ...run,
          variants: [...run.variants, variant],
          varModes: [...run.varModes, varMode],
        },
      });
    } else {
      useRunStore.setState({ run: newRun(table, Date.now(), variant, varMode) });
    }
  }, [table, variant, varMode]);

  const mark = useCallback(
    (e: UiTestEvent) => {
      const { run } = useRunStore.getState();
      if (!sameTable(run, table)) return;
      if (e === "search" && run.events.includes("search")) return;
      useRunStore.setState({ run: { ...run, events: [...run.events, e] } });
    },
    [table],
  );

  /** A long press just varied `pieces` of the `available` pending pieces of
   *  this dish, `ms` after the sheet opened: count it and watch the next
   *  10 s for a correction */
  const conversion = useCallback(
    (menuItemId: string, ms: number, pieces: number, available: number) => {
      const { run } = useRunStore.getState();
      if (!sameTable(run, table)) return;
      useRunStore.setState({
        run: {
          ...run,
          events: [...run.events, "conversion"],
          conversionMs: run.conversionMs + Math.max(0, ms),
          conversionPieces: run.conversionPieces + pieces,
          conversionAvailable: run.conversionAvailable + available,
          partialConversions:
            run.partialConversions + (pieces < available ? 1 : 0),
          armed: { menuItemId, at: Date.now() },
        },
      });
    },
    [table],
  );

  /** Call before a − on a dish or reopening one of its lines: within 10 s of
   *  that dish's conversion it counts once as a quick fix */
  const checkQuickFix = useCallback(
    (menuItemId: string) => {
      const { run } = useRunStore.getState();
      if (!sameTable(run, table) || !run.armed) return;
      if (run.armed.menuItemId !== menuItemId) return;
      const recent = Date.now() - run.armed.at <= QUICK_FIX_MS;
      useRunStore.setState({
        run: {
          ...run,
          events: recent ? [...run.events, "quickFix"] : run.events,
          armed: null,
        },
      });
    },
    [table],
  );

  const finish = useCallback(
    (lineCount: number) => {
      const { run } = useRunStore.getState();
      const now = Date.now();
      const open = sameTable(run, table) ? run : null;
      const record = buildUiTestRecord({
        variant,
        varMode,
        device: deviceId(),
        table,
        startedAt: open ? open.startedAt : now,
        sentAt: now,
        lines: lineCount,
        events: open ? open.events : [],
        conversionMs: open ? open.conversionMs : 0,
        conversionPieces: open ? open.conversionPieces : 0,
        conversionAvailable: open ? open.conversionAvailable : 0,
        partialConversions: open ? open.partialConversions : 0,
        switched: open
          ? open.variants.length > 1 || open.varModes.length > 1
          : false,
      });
      void fetch("/api/ui-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...record, screen }),
        keepalive: true,
      }).catch(() => {});
      // a new round starts right away if the waiter stays on the screen
      useRunStore.setState({ run: newRun(table, now, variant, varMode) });
    },
    [variant, varMode, table, screen],
  );

  return { mark, finish, conversion, checkQuickFix };
}

function newRun(
  table: string | null,
  startedAt: number,
  variant: UiVariant,
  varMode: VarMode,
): Run {
  return {
    table,
    startedAt,
    events: [],
    variants: [variant],
    varModes: [varMode],
    conversionMs: 0,
    conversionPieces: 0,
    conversionAvailable: 0,
    partialConversions: 0,
    armed: null,
  };
}
