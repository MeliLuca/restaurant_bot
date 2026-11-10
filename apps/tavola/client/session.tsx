"use client";

// One table session for the guest's phone: joins (or silently rejoins) from
// the QR token, keeps state + menu fresh through the poller, and exposes the
// actions the screens need. Screens never call client/api.ts directly, so
// fatal answers (table closed, module off, cookie gone) are handled once here.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  GUEST_POLL_MS,
  type AddCartLineBody,
  type CreatePaymentBody,
  type MenuSnapshot,
  type StateResponse,
} from "@rms/qr-contracts";
import * as api from "./api";
import { GuestApiError } from "./api";

export type Phase =
  | "boot"
  | "welcome"
  | "joining"
  | "ready"
  | "closed"
  | "disabled"
  | "not_found"
  | "too_many"
  | "error";

interface Remembered {
  sessionId: string;
  tableLabel: string;
}

const rememberKey = (qr: string) => `tavola-joined:${qr}`;

function readRemembered(qr: string): Remembered | null {
  try {
    const raw = localStorage.getItem(rememberKey(qr));
    return raw ? (JSON.parse(raw) as Remembered) : null;
  } catch {
    return null;
  }
}

function writeRemembered(qr: string, r: Remembered | null) {
  try {
    if (r) localStorage.setItem(rememberKey(qr), JSON.stringify(r));
    else localStorage.removeItem(rememberKey(qr));
  } catch {
    /* ignore */
  }
}

/** What an action reports back to the screen that triggered it. */
export type ActionResult = { ok: true } | { ok: false; code: GuestApiError["code"] };

interface SessionCtx {
  qrToken: string;
  phase: Phase;
  /** label known before the first state arrives (from join / memory) */
  tableLabel: string | null;
  state: StateResponse | null;
  menu: MenuSnapshot | null;
  /** false while the phone cannot reach the server */
  online: boolean;
  join: (deviceName?: string) => Promise<void>;
  retry: () => void;
  addLine: (body: AddCartLineBody) => Promise<ActionResult>;
  setQuantity: (lineId: string, quantity: number) => Promise<ActionResult>;
  sendRound: () => Promise<ActionResult>;
  pay: (body: CreatePaymentBody) => Promise<ActionResult>;
}

const Ctx = createContext<SessionCtx | null>(null);

const FATAL: Partial<Record<GuestApiError["code"], Phase>> = {
  session_closed: "closed",
  module_disabled: "disabled",
  not_found: "not_found",
  too_many_devices: "too_many",
};

export function SessionProvider({ qrToken, children }: { qrToken: string; children: React.ReactNode }) {
  const [phase, setPhase] = useState<Phase>("boot");
  const [tableLabel, setTableLabel] = useState<string | null>(null);
  const [state, setState] = useState<StateResponse | null>(null);
  const [menu, setMenu] = useState<MenuSnapshot | null>(null);
  const [online, setOnline] = useState(true);
  const poller = useRef<api.Poller | null>(null);
  const rejoinTried = useRef(false);
  const [attempt, setAttempt] = useState(0);

  const stopPolling = () => {
    poller.current?.stop();
    poller.current = null;
  };

  const handleError = useCallback(
    (e: GuestApiError): boolean => {
      const fatal = FATAL[e.code];
      if (fatal && (e.code !== "not_found" || phase !== "ready")) {
        stopPolling();
        if (fatal === "closed") writeRemembered(qrToken, null);
        setPhase(fatal);
        return true;
      }
      if (e.code === "unauthorized") {
        stopPolling();
        // cookie gone or expired: try once to rejoin silently, then ask
        if (!rejoinTried.current) {
          rejoinTried.current = true;
          setPhase("joining");
          setAttempt((a) => a + 1);
        } else {
          writeRemembered(qrToken, null);
          setPhase("welcome");
        }
        return true;
      }
      return false;
    },
    [phase, qrToken],
  );

  const startPolling = useCallback(() => {
    stopPolling();
    poller.current = api.startStatePolling(GUEST_POLL_MS, {
      onState: (s) => {
        setState(s);
        setTableLabel(s.session.tableLabel);
        if (s.session.status === "closed") {
          stopPolling();
          writeRemembered(qrToken, null);
          setPhase("closed");
        } else if (!s.settings.enabled) {
          stopPolling();
          setPhase("disabled");
        }
      },
      onMenu: setMenu,
      onNetwork: setOnline,
      onError: (e) => {
        handleError(e);
      },
    });
  }, [handleError, qrToken]);

  const doJoin = useCallback(
    async (deviceName?: string) => {
      setPhase("joining");
      try {
        const r = await api.join({ qrToken, ...(deviceName ? { deviceName } : {}) });
        writeRemembered(qrToken, { sessionId: r.sessionId, tableLabel: r.tableLabel });
        setTableLabel(r.tableLabel);
        setOnline(true);
        setPhase("ready");
        rejoinTried.current = false;
        startPolling();
      } catch (e) {
        const err = e instanceof GuestApiError ? e : new GuestApiError("network", String(e));
        if (err.code === "network") setOnline(false);
        if (FATAL[err.code]) {
          setPhase(FATAL[err.code]!);
          if (err.code === "session_closed") writeRemembered(qrToken, null);
        } else {
          setPhase("error");
        }
      }
    },
    [qrToken, startPolling],
  );

  // first load and silent rejoin
  useEffect(() => {
    const remembered = readRemembered(qrToken);
    if (remembered) {
      setTableLabel(remembered.tableLabel);
      void doJoin();
    } else if (attempt === 0) {
      setPhase("welcome");
    } else {
      void doJoin();
    }
    return stopPolling;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrToken, attempt]);

  const run = useCallback(
    async (fn: () => Promise<unknown>): Promise<ActionResult> => {
      try {
        await fn();
        await poller.current?.refresh();
        return { ok: true };
      } catch (e) {
        const err = e instanceof GuestApiError ? e : new GuestApiError("network", String(e));
        if (err.code === "network") setOnline(false);
        handleError(err);
        void poller.current?.refresh();
        return { ok: false, code: err.code };
      }
    },
    [handleError],
  );

  const value = useMemo<SessionCtx>(
    () => ({
      qrToken,
      phase,
      tableLabel,
      state,
      menu,
      online,
      join: doJoin,
      retry: () => {
        rejoinTried.current = false;
        setAttempt((a) => a + 1);
      },
      addLine: (body) => run(() => api.addCartLine(body)),
      setQuantity: (lineId, q) => run(() => api.updateCartLine(lineId, q)),
      sendRound: () => run(() => api.sendRound()),
      pay: async (body) => {
        try {
          const r = await api.createPayment(body);
          window.location.assign(r.redirectUrl);
          return { ok: true };
        } catch (e) {
          const err = e instanceof GuestApiError ? e : new GuestApiError("network", String(e));
          handleError(err);
          void poller.current?.refresh();
          return { ok: false, code: err.code };
        }
      },
    }),
    [qrToken, phase, tableLabel, state, menu, online, doJoin, run, handleError],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession outside SessionProvider");
  return v;
}
