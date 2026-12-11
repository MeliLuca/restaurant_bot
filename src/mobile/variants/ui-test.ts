"use client";

import { useCallback, useEffect, useRef } from "react";
import {
  buildUiTestRecord,
  type UiTestEvent,
} from "@/lib/ui-test/record";
import { useUiVariant } from "./variant-store";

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

/**
 * Times one round on the order screen, from opening it to a successful send,
 * and counts a few signals of friction. Every variant calls it at the same
 * points (see the plan), so the numbers compare like with like. Fire and
 * forget: a failed log write never gets in the way of service.
 */
export function useUiTestRun(screen: "order", table: string | null) {
  const variant = useUiVariant();
  const startedAt = useRef(Date.now());
  const events = useRef<UiTestEvent[]>([]);
  const firstVariant = useRef(variant);
  const switched = useRef(false);

  useEffect(() => {
    if (variant !== firstVariant.current) switched.current = true;
  }, [variant]);

  const mark = useCallback((e: UiTestEvent) => {
    if (e === "search" && events.current.includes("search")) return;
    events.current.push(e);
  }, []);

  const finish = useCallback(
    (lineCount: number) => {
      const record = buildUiTestRecord({
        variant,
        device: deviceId(),
        table,
        startedAt: startedAt.current,
        sentAt: Date.now(),
        lines: lineCount,
        events: events.current,
        switched: switched.current,
      });
      void fetch("/api/ui-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...record, screen }),
        keepalive: true,
      }).catch(() => {});
      // a new round starts right away if the waiter stays on the screen
      startedAt.current = Date.now();
      events.current = [];
      firstVariant.current = variant;
      switched.current = false;
    },
    [variant, table, screen],
  );

  return { mark, finish };
}
