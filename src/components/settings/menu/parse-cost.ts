/** Optional cost input: "" = unknown (null), else a number ≥ 0; undefined = invalid */
export function parseCost(raw: string): number | null | undefined {
  const s = raw.trim().replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
}
