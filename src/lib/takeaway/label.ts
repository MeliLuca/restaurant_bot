import type { Order } from "@/lib/database.types";

/** "#1 Rossi", or just "#1" while the order has no name */
export function takeawayLabel(
  order: Pick<Order, "delivery_number" | "customer_name">,
): string {
  const number =
    order.delivery_number === null ? "" : `#${order.delivery_number}`;
  return [number, order.customer_name?.trim()].filter(Boolean).join(" ");
}
