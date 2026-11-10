import type { PrintFn } from "./rounds";

/**
 * POST {printUrl}/api/print/order with the ids of the lines just inserted —
 * the same call the POS makes after a round, so routing, templates and the
 * held-comanda queue (reprint popup) all apply.
 *
 * printed: every job went out. A job that failed or was held is already in
 * print_jobs, so the staff sees the reprint popup: no retry from here. Only a
 * request that never got an answer (Next down) asks for a retry.
 */
export function httpPrinter(printUrl: string, timeoutMs = 20_000): PrintFn {
  return async (orderId, orderItemIds) => {
    let res: Response;
    try {
      res = await fetch(`${printUrl}/api/print/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, orderItemIds }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      return { printed: false, retry: true };
    }
    const data = (await res.json().catch(() => null)) as { jobs?: Array<{ ok: boolean }> } | null;
    if (!res.ok || !Array.isArray(data?.jobs)) {
      // 5xx before any job was written (e.g. DB hiccup): nothing queued yet
      return { printed: false, retry: res.status >= 500 };
    }
    return { printed: data.jobs.every((j) => j.ok), retry: false };
  };
}
