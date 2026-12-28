import { DbError } from "@/lib/db-error";
import type { TranslationKey } from "@/lib/i18n/dictionaries";

const BY_CODE: Record<string, TranslationKey> = {
  "": "settingsUi.errOffline",
  "23505": "settingsUi.errDuplicate",
  "23503": "settingsUi.errInUse",
  "23502": "settingsUi.errInvalid",
  "23514": "settingsUi.errInvalid",
  "22001": "settingsUi.errInvalid",
  "22003": "settingsUi.errInvalid",
  "22P02": "settingsUi.errInvalid",
  "42501": "settingsUi.errRefused",
  // one row asked, none found: deleted by someone else meanwhile
  PGRST116: "settingsUi.errGone",
};

/** `raise exception` in our own migrations: a sentence written for people */
const RAISED = "P0001";

/**
 * What went wrong, in words for the screen. Database refusals go by their code,
 * never by their text. Any other `Error` with a sentence of its own (our API
 * routes) keeps it. The raw error always goes to the console.
 */
export function errorText(
  e: unknown,
  t: (key: TranslationKey) => string,
  fallback: string = t("common.somethingWrong"),
): string {
  console.error(e);
  if (e instanceof DbError) {
    if (e.code === "23503" && e.inUse) return t(e.inUse);
    if (e.code === RAISED) return e.message;
    const key = e.code === undefined ? undefined : BY_CODE[e.code];
    return key ? t(key) : fallback;
  }
  // `fetch` that never got an answer; any other TypeError is a bug of ours
  if (e instanceof TypeError)
    return /fetch|network|load failed/i.test(e.message)
      ? t("settingsUi.errOffline")
      : fallback;
  return e instanceof Error && e.message ? e.message : fallback;
}
