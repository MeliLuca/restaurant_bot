import type { UiMode } from "@/stores/ui-mode-store";

const PARAM = "ui";
const MODES: readonly UiMode[] = ["auto", "desktop", "mobile"];

/**
 * `?ui=desktop` on the address the page was opened with: how the Android app
 * tells this device which interface to use. Null = nothing asked, keep the
 * saved choice.
 */
export function uiModeFromSearch(search: string): UiMode | null {
  const value = new URLSearchParams(search).get(PARAM);
  return MODES.find((m) => m === value) ?? null;
}

/** The same query without `ui`, so going back to it never re-applies it. */
export function searchWithoutUiMode(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(PARAM);
  const rest = params.toString();
  return rest ? `?${rest}` : "";
}
