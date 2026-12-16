"use client";

import { useEffect, useState } from "react";
import { fetchOpenOrderById } from "@/lib/api";
import { useT } from "@/lib/i18n/use-translation";
import { OrderScreen } from "./order-screen";

/**
 * Order taking for a take-away, addressed by the order itself.
 *
 * The table flow can name its target from the URL alone; a take-away's name
 * lives on the order, so it is fetched once before the shared screen binds the
 * ticket. The name may be empty — it is optional and can be filled in at
 * "Rivedi" — so the header falls back to the nightly #N, and the kitchen slip
 * reads "Asporto #N" until a name is saved.
 */
export function TakeawayOrderScreen({ orderId }: { orderId: string }) {
  const t = useT();
  const [order, setOrder] = useState<{
    name: string;
    number: number | null;
    rootOrderId: string;
  } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    void fetchOpenOrderById(orderId)
      .then((o) => {
        if (!alive) return;
        if (o)
          setOrder({
            name: o.order.customer_name ?? "",
            number: o.order.delivery_number ?? null,
            rootOrderId: o.order.parent_order_id ?? o.order.id,
          });
        else setFailed(true);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [orderId]);

  if (failed) {
    return <p className="p-4 text-sm text-destructive">{t("m.loadFailed")}</p>;
  }
  if (order === null) {
    return <p className="p-4 text-muted-foreground">{t("common.loading")}</p>;
  }

  return (
    <OrderScreen
      target={{
        kind: "takeaway",
        orderId,
        ...order,
        onRenamed: (name) => setOrder((o) => (o ? { ...o, name } : o)),
      }}
    />
  );
}
