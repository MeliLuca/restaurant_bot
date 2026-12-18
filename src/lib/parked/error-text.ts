import type { TFn } from "@/lib/i18n/use-translation";

/** The database's refusals, in the waiter's words */
export function parkedErrorText(e: unknown, t: TFn): string | undefined {
  const message = e instanceof Error ? e.message : undefined;
  if (message?.includes("PARKED_HELD")) return t("parked.heldElsewhere");
  if (message?.includes("ORDER_CLOSED")) return t("parked.orderClosed");
  return message;
}
