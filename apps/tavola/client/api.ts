// Typed client for the guest API (/api/s/*). Every response is validated
// with the contract's zod schema, so a backend drift shows up as an error here
// instead of a half-rendered screen. With NEXT_PUBLIC_TAVOLA_MOCK=1 the same
// calls go to an in-browser fake (client/mock.ts) instead of the network.

import { z } from "zod";
import {
  CartLineView,
  CreatePaymentResponse,
  GuestError,
  JoinResponse,
  MenuSnapshot,
  PaymentView,
  RoundView,
  StateResponse,
  type AddCartLineBody,
  type CreatePaymentBody,
  type GuestErrorCode,
  type JoinBody,
} from "@rms/qr-contracts";

export const MOCK = process.env.NEXT_PUBLIC_TAVOLA_MOCK === "1";

/** A GuestError from the server, or a client-side failure. */
export class GuestApiError extends Error {
  constructor(
    /** contract code, or "network" (no answer) / "bad_response" (contract drift) */
    readonly code: GuestErrorCode | "network" | "bad_response",
    message: string,
    readonly status = 0,
  ) {
    super(message);
    this.name = "GuestApiError";
  }
}

type FetchFn = (input: string, init: RequestInit) => Promise<Response>;

let mockFetch: FetchFn | null = null;
async function transport(): Promise<FetchFn> {
  if (!MOCK) return (input, init) => fetch(input, init);
  if (!mockFetch) mockFetch = (await import("./mock")).mockFetch;
  return mockFetch;
}

async function call<S extends z.ZodTypeAny>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  schema: S | null,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; data: z.infer<S> | null; headers: Headers }> {
  const f = await transport();
  let res: Response;
  try {
    res = await f(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new GuestApiError("network", "network error");
  }

  if (res.status === 204 || res.status === 304) {
    return { status: res.status, data: null, headers: res.headers };
  }

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    /* empty or non-JSON body */
  }

  if (!res.ok) {
    const err = GuestError.safeParse(json);
    if (err.success) {
      throw new GuestApiError(err.data.error.code, err.data.error.message, res.status);
    }
    throw new GuestApiError("bad_response", `HTTP ${res.status}`, res.status);
  }
  if (!schema) return { status: res.status, data: null, headers: res.headers };

  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    console.error(`[tavola] ${method} ${path}: response does not match the contract`, parsed.error);
    throw new GuestApiError("bad_response", "response does not match the contract", res.status);
  }
  return { status: res.status, data: parsed.data, headers: res.headers };
}

// --- endpoints ---------------------------------------------------------------

export async function join(body: JoinBody): Promise<JoinResponse> {
  const r = await call("POST", "/api/s/join", JoinResponse, body);
  return r.data!;
}

/** `null` when the server answered 304 (nothing changed since `etag`). */
export async function getState(etag?: string | null): Promise<StateResponse | null> {
  const r = await call(
    "GET",
    "/api/s/state",
    StateResponse,
    undefined,
    etag ? { "If-None-Match": etag } : {},
  );
  return r.status === 304 ? null : r.data!;
}

export async function getMenu(): Promise<MenuSnapshot> {
  return (await call("GET", "/api/s/menu", MenuSnapshot)).data!;
}

export async function addCartLine(body: AddCartLineBody): Promise<CartLineView> {
  return (await call("POST", "/api/s/cart", CartLineView, body)).data!;
}

/** Quantity 0 deletes the line (the server answers 204 → null). */
export async function updateCartLine(lineId: string, quantity: number): Promise<CartLineView | null> {
  return (await call("PATCH", `/api/s/cart/${encodeURIComponent(lineId)}`, CartLineView, { quantity }))
    .data;
}

export async function deleteCartLine(lineId: string): Promise<void> {
  await call("DELETE", `/api/s/cart/${encodeURIComponent(lineId)}`, null);
}

export async function sendRound(): Promise<RoundView> {
  return (await call("POST", "/api/s/rounds", RoundView, {})).data!;
}

export async function createPayment(body: CreatePaymentBody): Promise<CreatePaymentResponse> {
  return (await call("POST", "/api/s/payments", CreatePaymentResponse, body)).data!;
}

export async function getPayment(paymentId: string): Promise<PaymentView> {
  return (await call("GET", `/api/s/payments/${encodeURIComponent(paymentId)}`, PaymentView)).data!;
}

// --- polling -----------------------------------------------------------------

export interface PollerEvents {
  onState: (s: StateResponse) => void;
  onMenu: (m: MenuSnapshot) => void;
  onError: (e: GuestApiError) => void;
  /** true while the last request failed for lack of network */
  onNetwork: (ok: boolean) => void;
}

export interface Poller {
  /** re-read now, ignoring the etag (after a change made from this phone) */
  refresh: () => Promise<void>;
  stop: () => void;
}

/**
 * Reads /api/s/state every GUEST_POLL_MS with If-None-Match, and re-reads
 * /api/s/menu whenever `menuVersion` changes. Pauses while the tab is hidden
 * and catches up as soon as it is visible again. Stops by itself on errors
 * that need the guest to act (session closed, cookie gone, module off).
 */
export function startStatePolling(intervalMs: number, ev: PollerEvents): Poller {
  let etag: string | null = null;
  let menuVersion: string | null = null;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inflight: Promise<void> | null = null;

  const schedule = () => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void tick(false), intervalMs);
  };

  const tick = (force: boolean): Promise<void> => {
    if (inflight && !force) return inflight;
    const run = (async () => {
      if (stopped) return;
      if (!force && typeof document !== "undefined" && document.hidden) return;
      try {
        const s = await getState(force ? null : etag);
        ev.onNetwork(true);
        if (s) {
          etag = s.etag;
          if (s.menuVersion !== menuVersion) {
            const m = await getMenu();
            menuVersion = m.version;
            ev.onMenu(m);
          }
          ev.onState(s);
        }
      } catch (e) {
        const err = e instanceof GuestApiError ? e : new GuestApiError("network", String(e));
        if (err.code === "network") {
          ev.onNetwork(false);
        } else {
          ev.onError(err);
          if (["unauthorized", "session_closed", "module_disabled"].includes(err.code)) {
            stopped = true;
          }
        }
      }
    })();
    inflight = run;
    return run.finally(() => {
      if (inflight === run) inflight = null;
      schedule();
    });
  };

  const onVisible = () => {
    if (!document.hidden) void tick(false);
  };
  document.addEventListener("visibilitychange", onVisible);
  void tick(true);

  return {
    refresh: () => tick(true),
    stop: () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    },
  };
}
