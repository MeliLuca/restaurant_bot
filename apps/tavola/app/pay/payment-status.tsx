"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type Status = "created" | "pending" | "succeeded" | "recorded" | "failed" | "canceled" | "expired";

const TEXT: Record<Status, string> = {
  created: "Stiamo confermando il pagamento…",
  pending: "Stiamo confermando il pagamento…",
  succeeded: "Pagamento riuscito, grazie!",
  recorded: "Pagamento riuscito e registrato in cassa, grazie!",
  failed: "Il pagamento non è andato a buon fine.",
  canceled: "Pagamento annullato: non è stato addebitato nulla.",
  expired: "Il tempo per pagare è scaduto.",
};

/** Polls GET /api/s/payments/:id until the payment leaves created/pending. */
export function PaymentStatusPoller({ paymentId, backHref }: { paymentId: string; backHref: string }) {
  const [status, setStatus] = useState<Status | "error">("pending");

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const r = await fetch(`/api/s/payments/${paymentId}`, { cache: "no-store" });
        if (!r.ok) {
          if (!stop) setStatus("error");
          return;
        }
        const p = (await r.json()) as { status: Status };
        if (stop) return;
        setStatus(p.status);
        if (p.status === "created" || p.status === "pending") timer = setTimeout(tick, 1500);
      } catch {
        if (!stop) timer = setTimeout(tick, 3000);
      }
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [paymentId]);

  return (
    <>
      <h1 style={{ fontSize: 22 }}>
        {status === "error" ? "Non riusciamo a leggere il pagamento." : TEXT[status]}
      </h1>
      <p>
        <Link href={backHref}>Torna al tavolo</Link>
      </p>
    </>
  );
}
