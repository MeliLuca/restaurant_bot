// POST /api/print/receipt — fire the full CASSA receipt for an order (all
// lines, company header, totals). Callable any time: checkout or reprint.
// With preconto: true it prints the same itemized bill under a big
// "PRE-CONTO / NON FISCALE" banner — purely informative: the order is not
// touched (this route never changes order/table state) beyond stamping
// preconto_at, which Gestione Sala Smart reads as "about to leave".
// Body: { orderId: string, preconto?: boolean }

import { NextResponse } from "next/server";
import { loadOrderPrintContext } from "@/lib/printing/data";
import { buildCassaPayload } from "@/lib/printing/route-order";
import { dispatchPayloads } from "@/lib/printing/dispatch";
import { getSupabase } from "@/lib/supabase/client";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const orderId: unknown = body?.orderId;
  if (typeof orderId !== "string") {
    return NextResponse.json({ error: "orderId is required" }, { status: 400 });
  }
  const preconto = body?.preconto === true;

  try {
    const ctx = await loadOrderPrintContext(orderId);
    if (!ctx) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    const payload = buildCassaPayload(
      ctx.order,
      ctx.items,
      ctx.printers,
      ctx.templates,
      ctx.settings,
      ctx.meta,
      preconto ? "PRECONTO" : "CONTO",
    );
    // No active CASSA printer (switched off in Impostazioni → Stampanti, e.g.
    // while it is unplugged): nothing to print, and that is not an error —
    // checkout must stay quiet. The pre-conto is still stamped below.
    if (!payload) {
      if (preconto) {
        await getSupabase()
          .from("orders")
          .update({ preconto_at: new Date().toISOString() })
          .eq("id", ctx.order.id);
      }
      return NextResponse.json({ jobs: [], noPrinter: true });
    }
    if (preconto) {
      // best effort: a missed stamp must never cost the customer their bill
      await getSupabase()
        .from("orders")
        .update({ preconto_at: new Date().toISOString() })
        .eq("id", ctx.order.id);
    }
    const jobs = await dispatchPayloads(ctx.order.id, [payload], "conto");
    return NextResponse.json({ jobs });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Print dispatch failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
