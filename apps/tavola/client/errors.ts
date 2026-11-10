import type { TKey } from "./i18n";
import type { GuestApiError } from "./api";

/** The guest-facing message for an action that failed. */
export function errorKey(code: GuestApiError["code"]): TKey {
  switch (code) {
    case "rate_limited":
    case "variations_disabled":
    case "payment_mode_disabled":
    case "items_locked":
    case "nothing_to_pay":
    case "payment_failed":
    case "invalid":
    case "not_found":
      return `errors.${code}`;
    case "network":
      return "errors.network";
    default:
      return "errors.generic";
  }
}
