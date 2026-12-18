"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useT } from "@/lib/i18n/use-translation";
import { deviceId } from "@/lib/parked/device-id";
import { parkedErrorText } from "@/lib/parked/error-text";
import { parkedSync } from "@/lib/parked/instance";
import {
  keyOfParked,
  routeTarget,
  shouldResume,
  targetsToPark,
} from "@/lib/parked/rules";
import { useParkedOrders, useParkedStore } from "@/stores/parked-store";
import { targetKey, unsentKeys, useTicketStore } from "@/stores/ticket-store";

const CHECKPOINT_MS = 800;

/**
 * Ordine in pausa, wiring only (the work is in lib/parked/sync.ts): park what
 * is left behind, resume what is being worked on, checkpoint resumed lines,
 * drop what another device took. Renders nothing; mounted once, signed in.
 */
function Sync() {
  const t = useT();
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const { rows, loaded } = useParkedOrders();
  const fetchStartedAt = useParkedStore((s) => s.fetchStartedAt);
  const key = useTicketStore(targetKey);
  const lines = useTicketStore((s) => s.lines);
  const drafts = useTicketStore((s) => s.drafts);
  const claims = useTicketStore((s) => s.claims);
  const draftCovers = useTicketStore((s) => s.draftCovers);
  const arrived = useRef("");

  const failed = (e: unknown) =>
    toast.error(t("parked.saveFailed"), {
      id: "parked-save",
      description: parkedErrorText(e, t),
    });

  useEffect(() => {
    parkedSync.onLost(() =>
      toast.warning(t("parked.taken", { name: t("parked.someone") })),
    );
  }, [t]);

  // leaving a ticket behind (other table, other page) pauses it
  useEffect(() => {
    const state = useTicketStore.getState();
    for (const k of targetsToPark(unsentKeys(state), targetKey(state), pathname, search)) {
      // queued behind any write in flight, never skipped
      parkedSync.park(k).catch(failed);
    }
    // only a change of place parks: lines alone changing must not
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, search, key]);

  useEffect(() => {
    // leaving the order screen: coming back counts as a new arrival
    if (!routeTarget(pathname, search)) arrived.current = "";
    if (!loaded || !key || parkedSync.busy(key)) return;
    const here = `${pathname}?${search}`;
    const arriving = routeTarget(pathname, search) === key && arrived.current !== here;
    if (arriving) arrived.current = here;
    const row = rows.find((r) => keyOfParked(r) === key) ?? null;
    const resume = shouldResume({
      row,
      device: deviceId(),
      hasLocalLines: lines.length > 0,
      arrivedOnPhoneOrder: arriving,
    });
    if (resume && !useTicketStore.getState().claims[key]) {
      parkedSync.resume(row!).catch(failed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, key, rows, lines.length > 0, pathname, search]);

  // a resumed order is saved as it changes, so a dead phone loses nothing
  useEffect(() => {
    const held = Object.keys(claims);
    if (held.length === 0) return;
    const timer = setTimeout(
      () => void parkedSync.checkpoint(held).catch(failed),
      CHECKPOINT_MS,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claims, lines, drafts, draftCovers]);

  useEffect(() => {
    const checkpointAll = () => {
      const state = useTicketStore.getState();
      const all = Array.from(
        new Set([...unsentKeys(state), ...Object.keys(state.claims)]),
      );
      return parkedSync.checkpoint(all).catch(() => {});
    };
    const onHidden = () => {
      if (document.visibilityState === "hidden") void checkpointAll();
    };
    const onPageHide = () => void checkpointAll();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  useEffect(() => {
    for (const { by } of parkedSync.dropLost()) {
      toast.warning(t("parked.taken", { name: by ?? t("parked.someone") }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, fetchStartedAt]);

  return null;
}

export function ParkedSync() {
  return (
    <Suspense fallback={null}>
      <Sync />
    </Suspense>
  );
}
