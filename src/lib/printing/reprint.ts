// Ristampa comande (user request 2026-12-18): a lost slip is sent again
// exactly as it was printed (bytes saved in print_jobs) or rebuilt for some
// lines only, always under a "RISTAMPA" banner so nobody makes it twice if
// the "lost" slip turns up. A reprint is a new print_jobs row, kind
// "comanda", whose label starts with "RISTAMPA · " (the list hides those).

import { getSupabase } from "@/lib/supabase/client";
import type { Printer } from "@/lib/database.types";
import { EscPos } from "./escpos";
import { dispatchBuffer, type DispatchResult } from "./dispatch";

export const REPRINT_LABEL = "RISTAMPA";
export const REPRINT_LABEL_PREFIX = `${REPRINT_LABEL} · `;

/** The banner printed before a reprinted slip: big, inverted, no cut */
export function reprintBanner(): Buffer {
  return new EscPos()
    .init()
    .align("center")
    .size(2, 2)
    .bold(true)
    .invert(true)
    .line(REPRINT_LABEL)
    .invert(false)
    .bold(false)
    .size(1, 1)
    .align("left")
    .line()
    .build();
}

export function withReprintBanner(payload: Buffer): Buffer {
  return Buffer.concat([reprintBanner(), payload]);
}

/** Reprint one saved comanda of the order; null when the job isn't a
 * printed comanda of that order */
export async function reprintJob(orderId: string, jobId: string): Promise<DispatchResult | null> {
  const { data: job, error } = await getSupabase()
    .from("print_jobs")
    .select("id, payload, label, kind, order_id, printer:printers(*)")
    .eq("id", jobId)
    .eq("order_id", orderId)
    .in("kind", ["comanda", "cambio_tavolo"])
    .maybeSingle();
  if (error) throw new Error(error.message);
  const printer = job?.printer as unknown as Printer | null;
  if (!job || !printer) return null;
  // bytea comes back hex-encoded ("\x1b40…")
  const bytes = Buffer.from(String(job.payload).replace(/^\\x/, ""), "hex");
  return dispatchBuffer(orderId, printer, withReprintBanner(bytes), "comanda", `${REPRINT_LABEL_PREFIX}${job.label ?? ""}`);
}
