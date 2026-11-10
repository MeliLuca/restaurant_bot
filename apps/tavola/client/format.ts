"use client";

import { useCallback } from "react";
import { useLang } from "./i18n";

/** Money as the guest reads it ("8,50 €" in Italian, "€8.50" in English). */
export function useMoney(currency = "EUR") {
  const { locale } = useLang();
  const euros = useCallback(
    (amount: number) =>
      new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount),
    [locale, currency],
  );
  const cents = useCallback((c: number) => euros(c / 100), [euros]);
  return { euros, cents };
}
