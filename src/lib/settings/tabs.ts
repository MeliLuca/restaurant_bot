/** Page tabs kept in the address (`?tab=`), so Back and links work */

/** The first tab is the default: missing or unknown values open it */
export function currentTab<T extends string>(
  param: string | null,
  tabs: readonly [T, ...T[]] | readonly T[],
): T {
  return tabs.find((t) => t === param) ?? tabs[0];
}

export function tabHref<T extends string>(
  base: string,
  tab: T,
  tabs: readonly T[],
): string {
  return tab === tabs[0] ? base : `${base}?tab=${tab}`;
}
