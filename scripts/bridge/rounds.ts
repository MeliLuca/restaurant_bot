import {
  Round,
  type RejectReason,
  type RoundLine,
  type RoundLineResult,
  type RoundResult,
  type SettingsSnapshot,
} from "@rms/qr-contracts";
import { appendRound, recomputeOrderTotals, type TicketLineInput } from "@/lib/orders/server-ops";
import { variationsToModifiers } from "@/lib/pos/variation-selection";
import type { Sb } from "./local";
import { chunks, errorMessage } from "./util";

/**
 * Apply one guest round to the local order.
 *
 * Nothing the phone sends is trusted beyond ids and quantities: names,
 * prices and availability are re-read from the local DB, modifiers are priced
 * from ingredients.price, and unit_price is derived by appendRound through
 * unitPriceWithModifiers. Lines that fail a check are rejected one by one; the
 * rest still goes to the kitchen.
 *
 * Idempotency: the round id is CLAIMED in qr_applied_rounds before any line
 * is written, then the row's result is filled in. A round seen again is
 * answered from that row and never written twice — even by two bridges.
 * Each order_items row reuses its guest line id, so a claim abandoned by a
 * crash is settled from what actually landed (see settleAbandoned).
 */

export interface PrintOutcome {
  /** the print API answered and every job went out */
  printed: boolean;
  /** the request itself never got an answer (Next down): worth retrying */
  retry: boolean;
}

export type PrintFn = (orderId: string, orderItemIds: string[]) => Promise<PrintOutcome>;

export interface ApplyRoundDeps {
  settings: SettingsSnapshot;
  print: PrintFn;
  /** called when printing could not even be requested */
  onPrintRetry?: (orderId: string, orderItemIds: string[]) => void;
  now?: () => Date;
}

/** A claim row whose result never got filled in (crash mid-apply). */
const CLAIM_MARK = "applying";
/** After this long a claim is considered abandoned (the process died). */
export const STALE_CLAIM_MS = 2 * 60 * 1000;

interface MenuRow {
  id: string;
  price: number;
  is_available: boolean;
  is_coperto: boolean;
  is_custom: boolean;
  allows_variations: boolean;
  visible_online: boolean;
  categories: { visible_online: boolean } | null;
  ingredients: Array<{ id: string; name: string; price: number; is_available: boolean }>;
}

export async function processRound(
  sb: Sb,
  raw: unknown,
  deps: ApplyRoundDeps,
): Promise<RoundResult | null> {
  const now = deps.now ?? (() => new Date());
  const parsed = Round.safeParse(raw);
  if (!parsed.success) {
    // answer what we can identify; something without an id can't be acked
    const id = (raw as { roundId?: unknown })?.roundId;
    const roundId = typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
    if (!roundId) return null;
    const lineIds = Array.isArray((raw as { lines?: unknown }).lines)
      ? ((raw as { lines: Array<{ lineId?: unknown }> }).lines
          .map((l) => l?.lineId)
          .filter((l): l is string => typeof l === "string" && /^[0-9a-f-]{36}$/i.test(l)))
      : [];
    return wholeRejection(roundId, lineIds, "invalid", now());
  }
  const round = parsed.data;

  // Seen before → the stored answer, nothing written again
  const stored = await readStored(sb, round.roundId);
  if (stored === "claimed") return null; // another apply in flight; ask again next cycle
  if (stored === "retry") return null; // nothing had landed: re-applied on the next pull
  if (stored) return stored;

  const pre = await preCheck(sb, round, deps.settings);
  if (pre) {
    const result = wholeRejection(
      round.roundId,
      round.lines.map((l) => l.lineId),
      pre,
      now(),
    );
    // rejections are stored too, so the answer stays the same if re-pulled
    await claim(sb, round, result);
    return (await readStored(sb, round.roundId)) as RoundResult;
  }

  // Claim before writing a single line
  const claimed = await claim(sb, round, {
    status: CLAIM_MARK,
    at: now().toISOString(),
    lineIds: round.lines.map((l) => l.lineId),
  });
  if (!claimed) {
    const again = await readStored(sb, round.roundId);
    return again === "claimed" || again === "retry" ? null : again;
  }

  let result: RoundResult;
  try {
    result = await applyLines(sb, round, deps, now);
  } catch (e) {
    // Lines may or may not be on the bill; leave the claim so it is never
    // re-applied blind. It turns into a rejection once stale (see readStored).
    throw new Error(`round ${round.roundId}: ${errorMessage(e)}`);
  }
  const { error } = await sb
    .from("qr_applied_rounds")
    .update({ result: result as never, applied_at: result.appliedAt })
    .eq("round_id", round.roundId);
  if (error) throw new Error(`round ${round.roundId} applied but not stored: ${error.message}`);
  return result;
}

function wholeRejection(
  roundId: string,
  lineIds: string[],
  reason: RejectReason,
  at: Date,
): RoundResult {
  return {
    roundId,
    status: "rejected",
    reason,
    lines: lineIds.map((lineId) => ({ lineId, status: "rejected", reason })),
    printed: false,
    appliedAt: at.toISOString(),
  };
}

interface ClaimMark {
  status: typeof CLAIM_MARK;
  at: string;
  lineIds?: string[];
}

async function readStored(
  sb: Sb,
  roundId: string,
): Promise<RoundResult | "claimed" | "retry" | null> {
  const { data, error } = await sb
    .from("qr_applied_rounds")
    .select("result, applied_at, order_id")
    .eq("round_id", roundId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const result = data.result as RoundResult | ClaimMark;
  if (result.status !== CLAIM_MARK) return result as RoundResult;

  const mark = result as ClaimMark;
  if (Date.now() - new Date(mark.at).getTime() < STALE_CLAIM_MS) return "claimed";
  return settleAbandoned(sb, roundId, data.order_id, mark);
}

/**
 * A claim whose apply died midway. Lines carry their guest line id as
 * order_items.id, so what landed is known exactly:
 * - nothing → drop the claim; the round is still pending in the guest app and
 *   is applied normally on the next pull (no kitchen slip was sent);
 * - some/all → answer "accepted" for those (their comanda may or may not have
 *   printed: printed=false, staff can reprint) and refresh the totals, so the
 *   guests are never told "rejected" for food that is coming.
 */
async function settleAbandoned(
  sb: Sb,
  roundId: string,
  orderId: string | null,
  mark: ClaimMark,
): Promise<RoundResult | "retry"> {
  const lineIds = mark.lineIds ?? [];
  let landed: string[] = [];
  if (orderId && lineIds.length) {
    const { data, error } = await sb
      .from("order_items")
      .select("id")
      .in("id", lineIds)
      .eq("order_id", orderId)
      .eq("source", "qr");
    if (error) throw new Error(error.message);
    landed = data.map((r) => r.id);
  }
  if (landed.length === 0) {
    const { error } = await sb.from("qr_applied_rounds").delete().eq("round_id", roundId);
    if (error) throw new Error(error.message);
    return "retry";
  }
  await recomputeOrderTotals(sb, orderId!);
  const got = new Set(landed);
  const settled: RoundResult = {
    roundId,
    status: "accepted",
    lines: lineIds.map((lineId) =>
      got.has(lineId)
        ? { lineId, status: "accepted" as const, orderItemId: lineId }
        : { lineId, status: "rejected" as const, reason: "invalid" as const },
    ),
    printed: false,
    appliedAt: new Date().toISOString(),
  };
  const { error } = await sb
    .from("qr_applied_rounds")
    .update({ result: settled as never, applied_at: settled.appliedAt })
    .eq("round_id", roundId);
  if (error) throw new Error(error.message);
  return settled;
}

/** Insert the round's row; false when it already exists (unique round_id). */
async function claim(sb: Sb, round: Round, result: unknown): Promise<boolean> {
  const { error } = await sb.from("qr_applied_rounds").insert({
    round_id: round.roundId,
    order_id: round.orderId,
    result: result as never,
  });
  if (!error) return true;
  if (error.code === "23505") return false;
  // the order may have been deleted: keep the answer, drop the link
  if (error.code === "23503") {
    const retry = await sb
      .from("qr_applied_rounds")
      .insert({ round_id: round.roundId, order_id: null, result: result as never });
    if (!retry.error) return true;
    if (retry.error.code === "23505") return false;
    throw new Error(retry.error.message);
  }
  throw new Error(error.message);
}

/** Whole-round checks: module on, order still the open whole-table check of
 * the table behind this QR. */
async function preCheck(
  sb: Sb,
  round: Round,
  settings: SettingsSnapshot,
): Promise<RejectReason | null> {
  if (!settings.enabled) return "module_disabled";
  const { data: order, error } = await sb
    .from("orders")
    .select("id, status, order_type, subtable, tables(qr_token)")
    .eq("id", round.orderId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!order || order.status !== "open") return "table_closed";
  const table = order.tables as unknown as { qr_token: string } | null;
  // a round must land on the order its QR belongs to, and only on the
  // whole-table check (split checks are not offered to guests)
  if (order.order_type !== "dine_in" || order.subtable !== null || table?.qr_token !== round.qrToken) {
    return "invalid";
  }
  return null;
}

async function applyLines(
  sb: Sb,
  round: Round,
  deps: ApplyRoundDeps,
  now: () => Date,
): Promise<RoundResult> {
  const itemIds = Array.from(new Set(round.lines.map((l) => l.menuItemId)));
  const addIds = Array.from(new Set(round.lines.flatMap((l) => l.addedIngredientIds)));
  const noteIds = Array.from(new Set(round.lines.flatMap((l) => l.noteIds)));

  const menu = new Map<string, MenuRow>();
  for (const ids of chunks(itemIds)) {
    const { data, error } = await sb
      .from("menu_items")
      .select(
        "id, price, is_available, is_coperto, is_custom, allows_variations, visible_online, categories(visible_online), ingredients(id, name, price, is_available)",
      )
      .in("id", ids);
    if (error) throw new Error(error.message);
    for (const row of data as unknown as MenuRow[]) menu.set(row.id, row);
  }
  const added = new Map<string, { id: string; name: string; price: number; is_available: boolean }>();
  for (const ids of chunks(addIds)) {
    const { data, error } = await sb
      .from("ingredients")
      .select("id, name, price, is_available")
      .in("id", ids);
    if (error) throw new Error(error.message);
    for (const row of data) added.set(row.id, row);
  }
  // notes are kept in the configured order (toggleNote's rule)
  const notes: Array<{ id: string; name: string }> = [];
  for (const ids of chunks(noteIds)) {
    const { data, error } = await sb
      .from("line_notes")
      .select("id, name, sort_order")
      .in("id", ids);
    if (error) throw new Error(error.message);
    notes.push(...data);
  }
  const noteRank = new Map(
    (notes as Array<{ id: string; name: string; sort_order: number }>)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map((n, i) => [n.id, { name: n.name, rank: i }]),
  );

  const lineResults: RoundLineResult[] = [];
  const accepted: Array<{ line: RoundLine; input: TicketLineInput }> = [];
  for (const line of round.lines) {
    const check = checkLine(line, menu, added, noteRank, deps.settings);
    if ("reason" in check) {
      lineResults.push({ lineId: line.lineId, status: "rejected", reason: check.reason });
    } else {
      accepted.push({ line, input: check.input });
      lineResults.push({ lineId: line.lineId, status: "accepted" });
    }
  }

  if (accepted.length === 0) {
    const reasons = new Set(lineResults.map((l) => l.reason));
    return {
      roundId: round.roundId,
      status: "rejected",
      ...(reasons.size === 1 ? { reason: lineResults[0].reason } : {}),
      lines: lineResults,
      printed: false,
      appliedAt: now().toISOString(),
    };
  }

  const newIds = await appendRound(
    sb,
    round.orderId,
    accepted.map((a) => a.input),
    "qr",
  );
  const idByLine = new Map(accepted.map((a, i) => [a.line.lineId, newIds[i]]));
  for (const r of lineResults) {
    const id = idByLine.get(r.lineId);
    if (id) r.orderItemId = id;
  }

  let printed = false;
  try {
    const outcome = await deps.print(round.orderId, newIds);
    printed = outcome.printed;
    if (outcome.retry) deps.onPrintRetry?.(round.orderId, newIds);
  } catch {
    deps.onPrintRetry?.(round.orderId, newIds);
  }

  return {
    roundId: round.roundId,
    status: "accepted",
    lines: lineResults,
    printed,
    appliedAt: now().toISOString(),
  };
}

const hasDuplicates = (ids: string[]) => new Set(ids).size !== ids.length;

function checkLine(
  line: RoundLine,
  menu: Map<string, MenuRow>,
  pantryRows: Map<string, { id: string; name: string; price: number; is_available: boolean }>,
  notes: Map<string, { name: string; rank: number }>,
  settings: SettingsSnapshot,
): { input: TicketLineInput } | { reason: RejectReason } {
  const item = menu.get(line.menuItemId);
  if (!item || item.is_custom) return { reason: "unknown_item" };
  if (item.is_coperto) return { reason: "coperto" };
  if (!item.visible_online || !item.categories?.visible_online) return { reason: "unavailable" };
  if (!item.is_available || item.ingredients.some((g) => !g.is_available)) {
    return { reason: "unavailable" };
  }

  const edits = line.removedIngredientIds.length + line.addedIngredientIds.length;
  // note rapide count as variations for guests (SettingsSnapshot.allowVariations)
  if ((edits > 0 || line.noteIds.length > 0) && !settings.allowVariations) {
    return { reason: "variations_not_allowed" };
  }
  if (edits > 0 && !item.allows_variations) return { reason: "variations_not_allowed" };

  if (
    hasDuplicates(line.removedIngredientIds) ||
    hasDuplicates(line.addedIngredientIds) ||
    hasDuplicates(line.noteIds)
  ) {
    return { reason: "invalid" };
  }
  const own = new Map(item.ingredients.map((g) => [g.id, g]));
  if (line.removedIngredientIds.some((id) => !own.has(id))) return { reason: "invalid" };
  for (const id of line.addedIngredientIds) {
    const g = pantryRows.get(id);
    if (!g || own.has(id)) return { reason: "invalid" };
    if (!g.is_available) return { reason: "unavailable" };
  }
  if (line.noteIds.some((id) => !notes.has(id))) return { reason: "invalid" };

  const toOption = (g: { id: string; name: string; price: number }) => ({
    id: g.id,
    name: g.name,
    price: Number(g.price),
  });
  const modifiers = variationsToModifiers(
    item.ingredients.map(toOption),
    line.addedIngredientIds.map((id) => toOption(pantryRows.get(id)!)),
    { removedIds: line.removedIngredientIds, addedIds: line.addedIngredientIds },
  );
  const lineNotes = line.noteIds
    .map((id) => notes.get(id)!)
    .sort((a, b) => a.rank - b.rank)
    .map((n) => n.name);

  return {
    input: {
      // the guest line id becomes the order_items id (crash recovery)
      id: line.lineId,
      menuItemId: item.id,
      // BASE price from the DB; appendRound adds the modifiers
      unitPrice: Number(item.price),
      quantity: line.quantity,
      notes: lineNotes,
      modifiers: modifiers.map((m) => ({
        ingredientId: m.ingredientId!,
        name: m.name,
        priceAdjustment: m.priceAdjustment,
        isRemoval: m.isRemoval,
        ...(m.creditPrice !== undefined ? { creditPrice: m.creditPrice } : {}),
      })),
    },
  };
}
