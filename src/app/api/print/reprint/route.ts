// POST /api/print/reprint — reprint lost comande (user request 2026-12-18).
// Body: { orderId, jobId } → the saved slip again, under a RISTAMPA banner;
//       { orderId, orderItemIds } → a new slip with only those lines, per
//       station, under the same banner. The bill is never touched.

import { NextResponse } from "next/server";
import { loadOrderPrintContext } from "@/lib/printing/data";
import { buildProductionPayloads } from "@/lib/printing/route-order";
import { dispatchPayloads } from "@/lib/printing/dispatch";
import { REPRINT_LABEL, REPRINT_LABEL_PREFIX, reprintJob } from "@/lib/printing/reprint";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const orderId: unknown = body?.orderId;
  const jobId: unknown = body?.jobId;
  const orderItemIds: unknown = body?.orderItemIds;
  if (typeof orderId !== "string") {
    return NextResponse.json({ error: "orderId is required" }, { status: 400 });
  }
  const ids =
    Array.isArray(orderItemIds) && orderItemIds.length > 0 && orderItemIds.every((i) => typeof i === "string")
      ? (orderItemIds as string[])
      : null;
  if ((typeof jobId === "string") === (ids !== null)) {
    return NextResponse.json(
      { error: "Pass either jobId or a non-empty orderItemIds array" },
      { status: 400 },
    );
  }

  try {
    if (typeof jobId === "string") {
      const job = await reprintJob(orderId, jobId);
      if (!job) return NextResponse.json({ error: "Comanda not found" }, { status: 404 });
      return NextResponse.json({ jobs: [job] });
    }
    const ctx = await loadOrderPrintContext(orderId, ids!);
    if (!ctx) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    const payloads = buildProductionPayloads(ctx.items, ctx.printers, ctx.templates, ctx.settings, ctx.meta).map(
      (p) => (p.ticket.kind === "CASSA" ? p : { ...p, ticket: { ...p.ticket, banner: [REPRINT_LABEL] } }),
    );
    const jobs = await dispatchPayloads(ctx.order.id, payloads, "comanda", REPRINT_LABEL_PREFIX);
    return NextResponse.json({ jobs });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Reprint failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
