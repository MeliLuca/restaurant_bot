// Fixed tax rate applied to all orders (IVA ristorazione 10%; prices are IVA inclusa). Snapshotted onto each
// order row at write time so historical orders survive future rate changes.
export const TAX_RATE = 0.1;

export const CURRENCY_FORMATTER = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function formatMoney(amount: number): string {
  return CURRENCY_FORMATTER.format(amount);
}
