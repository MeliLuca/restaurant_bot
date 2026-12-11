"use client";

import { BillView } from "@/mobile/components/bill-view";
import { OrderScreen, type OrderTarget } from "@/mobile/components/order-screen";
import { BillViewB } from "./b/bill";
import { OrderScreenB } from "./b/order";
import { OrderScreenC } from "./c";
import { useUiVariant } from "./variant-store";

/** Table order screen in the variant this device has chosen. */
export function OrderScreenSwitch({ target }: { target: OrderTarget }) {
  const variant = useUiVariant();
  if (variant === "B") return <OrderScreenB target={target} />;
  if (variant === "C") return <OrderScreenC target={target} />;
  return <OrderScreen target={target} />;
}

/** Bill screen: A is today's; B and C share the compact one. */
export function BillViewSwitch({ orderId }: { orderId: string }) {
  const variant = useUiVariant();
  if (variant === "A") return <BillView orderId={orderId} />;
  return <BillViewB orderId={orderId} />;
}
