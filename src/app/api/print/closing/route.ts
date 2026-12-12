// POST /api/print/closing — "Chiusura della serata": print the night's total
// split by menu category on the active CASSA printer. Read-only: no order or
// table is touched, open tables stay open and keep counting as open.
// Body: { dayStart?: ISO string } — the service day to report (default: the
// current one, 6 AM → 6 AM like Statistiche serata).

import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/client";
import { dispatchBuffer } from "@/lib/printing/dispatch";
import { buildClosingReport, renderClosingReport } from "@/lib/printing/closing";
import { currentServiceDayStart, fetchOrdersForServiceDay } from "@/lib/stats-api";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const rawDay: unknown = body?.dayStart;
  const dayStart =
    typeof rawDay === "string" && !Number.isNaN(Date.parse(rawDay))
      ? new Date(rawDay)
      : currentServiceDayStart();

  try {
    const sb = getSupabase();
    const [printersResult, categoriesResult, settingsResult, orders] = await Promise.all([
      sb.from("printers").select("*").eq("printer_type", "CASSA").eq("is_active", true),
      sb.from("categories").select("id, name"),
      sb.from("restaurant_settings").select("business_name").maybeSingle(),
      fetchOrdersForServiceDay(dayStart),
    ]);
    if (printersResult.error) throw new Error(printersResult.error.message);
    if (categoriesResult.error) throw new Error(categoriesResult.error.message);
    const printer = printersResult.data[0];
    if (!printer) {
      return NextResponse.json(
        { error: "Nessuna stampante CASSA attiva" },
        { status: 409 },
      );
    }

    const report = buildClosingReport(
      orders,
      new Map(categoriesResult.data.map((c) => [c.id, c.name])),
    );
    const data = renderClosingReport(report, {
      dayStart,
      printedAt: new Date(),
      paperSize: printer.paper_size,
      restaurantName: settingsResult.data?.business_name || undefined,
    });
    const job = await dispatchBuffer(null, printer, data, "other", "Chiusura serata");
    if (!job.ok) {
      return NextResponse.json({ error: job.error ?? "Stampa non riuscita", report }, { status: 502 });
    }
    return NextResponse.json({ report, job });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
