/** mirrors UiVariant in src/mobile/variants/variant-store.ts (lib may not import mobile) */
export type UiVariant = "A" | "B" | "C";

/** mirrors VarMode in src/mobile/variants/var-mode-store.ts */
export type VarMode = "V1" | "V2";

export type UiTestEvent =
  | "variation"
  | "listRemove"
  | "search"
  /** a long press varied pieces already on the order (V1/V2 test) */
  | "conversion"
  /** within 10 s of a conversion, a − on that dish or a reopen of its line */
  | "quickFix";

/** One sent round, as written to the log: the raw material for comparing
 *  the variants the morning after. */
export interface UiTestRecord {
  variant: UiVariant;
  screen: "order";
  device: string;
  table: string | null;
  startedAt: string;
  sentAt: string;
  durationMs: number;
  lines: number;
  variationOpens: number;
  listRemoves: number;
  searchUsed: boolean;
  /** the variant changed while this round was being taken: its timing
   *  belongs to neither and is left out of the comparison */
  switched: boolean;
  /** V1/V2 variation test: the version this device ran */
  varMode: VarMode;
  conversions: number;
  /** summed time from opening a conversion to confirming it */
  conversionMs: number;
  /** summed pieces varied, and summed plain pieces offered (N), over the
   *  round's conversions: pieces / available = how much of N gets varied */
  conversionPieces: number;
  conversionAvailable: number;
  /** conversions that varied fewer pieces than were on the order */
  partialConversions: number;
  quickFixes: number;
}

export function buildUiTestRecord(input: {
  variant: UiVariant;
  device: string;
  table: string | null;
  startedAt: number;
  sentAt: number;
  lines: number;
  events: UiTestEvent[];
  switched: boolean;
  varMode: VarMode;
  conversionMs: number;
  conversionPieces: number;
  conversionAvailable: number;
  partialConversions: number;
}): UiTestRecord {
  const count = (e: UiTestEvent) => input.events.filter((x) => x === e).length;
  return {
    variant: input.variant,
    screen: "order",
    device: input.device,
    table: input.table,
    startedAt: new Date(input.startedAt).toISOString(),
    sentAt: new Date(input.sentAt).toISOString(),
    durationMs: Math.max(0, input.sentAt - input.startedAt),
    lines: input.lines,
    variationOpens: count("variation"),
    listRemoves: count("listRemove"),
    searchUsed: count("search") > 0,
    switched: input.switched,
    varMode: input.varMode,
    conversions: count("conversion"),
    conversionMs: Math.max(0, input.conversionMs),
    conversionPieces: Math.max(0, input.conversionPieces),
    conversionAvailable: Math.max(0, input.conversionAvailable),
    partialConversions: Math.max(0, input.partialConversions),
    quickFixes: count("quickFix"),
  };
}

const VARIANTS: readonly string[] = ["A", "B", "C"];
const VAR_MODES: readonly string[] = ["V1", "V2"];

/** Server-side guard for POST /api/ui-test: only a well-formed record is
 *  written, never arbitrary client text. */
export function isUiTestRecord(x: unknown): x is UiTestRecord {
  if (!x || typeof x !== "object") return false;
  const r = x as Record<string, unknown>;
  const str = (v: unknown, max: number) =>
    typeof v === "string" && v.length <= max;
  const num = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e9;
  return (
    VARIANTS.includes(r.variant as string) &&
    r.screen === "order" &&
    str(r.device, 64) &&
    (r.table === null || str(r.table, 64)) &&
    str(r.startedAt, 40) &&
    str(r.sentAt, 40) &&
    num(r.durationMs) &&
    num(r.lines) &&
    num(r.variationOpens) &&
    num(r.listRemoves) &&
    typeof r.searchUsed === "boolean" &&
    typeof r.switched === "boolean" &&
    VAR_MODES.includes(r.varMode as string) &&
    num(r.conversions) &&
    num(r.conversionMs) &&
    num(r.conversionPieces) &&
    num(r.conversionAvailable) &&
    num(r.partialConversions) &&
    num(r.quickFixes)
  );
}
