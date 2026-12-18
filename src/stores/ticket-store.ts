import { create } from "zustand";
import { calcTotals, unitPriceWithModifiers } from "@/lib/money";
import type { MenuItem } from "@/lib/database.types";
import type { CustomSpec } from "@/lib/custom-dish/spec";

/** One variation on a cart line — name/price snapshotted from the pantry */
export interface SelectedModifier {
  ingredientId: string;
  name: string;
  /** List price as an addition; always 0 on a removal, which never deducts */
  priceAdjustment: number;
  isRemoval: boolean;
  /** Removals only: the ingredient's listino price, which offsets an added
   * ingredient (swap). Pricing-only, never written to the DB. */
  creditPrice?: number;
}

export interface TicketLine {
  /** Ticket-local identity: the same item with different modifiers makes
   * separate lines, so menuItemId alone can't address one */
  lineId: string;
  menuItemId: string;
  /** What the menu called it when it was tapped: the dish name, or the codice
   * for the categories the listino numbers instead of naming (pizze,
   * bruschette). Display only — nothing written to the DB reads it, so the
   * kitchen slip and the receipt still print the full name from menu_items. */
  name: string;
  /** Ingredient caption shown under `name`; set only where the name alone
   * would not identify the dish, i.e. when `name` is a bare codice */
  ingredients?: string | null;
  /** Listino codice of the dish, shown as a grey chip on the bill (display
   * only, like `name`) */
  codice?: string | null;
  /** Base menu price; the charged price adds the modifier adjustments */
  unitPrice: number;
  quantity: number;
  modifiers: SelectedModifier[];
  /** Note rapide for the kitchen ("Ben cotta", "Prima"); free, printed under
   * the line. Absent and [] both mean none. */
  notes?: string[];
  /** The cover charge: always the first line */
  coperto?: boolean;
  /** Price manually overridden for this ticket only (never the menu) */
  priceOverridden?: boolean;
  /** "Fuori menù" line (AI prototype): its own name, written to
   * order_items.custom_name and printed instead of the placeholder item's. */
  customName?: string;
  /** "Su misura" request snapshot (search card or AI dialog), frozen when
   * the line was added; written to order_items.custom_spec for the
   * analytics, never shown. */
  customSpec?: CustomSpec;
}

/** Price charged per unit of a line: base price + modifier adjustments */
export function lineUnitPrice(line: TicketLine): number {
  return unitPriceWithModifiers(line.unitPrice, line.modifiers);
}

let lineSeq = 0;
const nextLineId = () => `line-${Date.now()}-${++lineSeq}`;

/** Everything that makes a line what it is, whatever order it was chosen in.
 * Lines with the same key are the same thing ordered more than once. A
 * modifier's direction is part of it: "no mozzarella" must never join "extra
 * mozzarella". */
function contentKey(l: TicketLine): string {
  return JSON.stringify([
    l.menuItemId,
    l.unitPrice,
    l.modifiers
      .map((m) =>
        [m.ingredientId, m.isRemoval, m.priceAdjustment, m.creditPrice ?? 0].join(":"),
      )
      .sort(),
    [...(l.notes ?? [])].sort(),
    l.customName ?? null,
    l.customSpec ?? null,
  ]);
}

/** The shape every list of pending lines is kept in: the coperto first, and
 * equal lines joined into the first of them with the quantities summed. */
function tidy(lines: TicketLine[]): TicketLine[] {
  const byKey = new Map<string, TicketLine>();
  for (const l of [
    ...lines.filter((l) => l.coperto),
    ...lines.filter((l) => !l.coperto),
  ]) {
    const key = contentKey(l);
    const same = byKey.get(key);
    byKey.set(key, same ? { ...same, quantity: same.quantity + l.quantity } : l);
  }
  return Array.from(byKey.values());
}

/** What the variation form chose; basePrice null = price left alone */
export interface PieceChange {
  modifiers: SelectedModifier[];
  notes: string[];
  basePrice: number | null;
}

function applyChange(l: TicketLine, change: PieceChange): TicketLine {
  const { modifiers, notes, basePrice } = change;
  const changed = { ...l, modifiers, notes };
  return basePrice === null ? changed : withPrice(changed, basePrice);
}

function withPrice(l: TicketLine, unitPrice: number): TicketLine {
  return { ...l, unitPrice, priceOverridden: true };
}

/** The pending covers line: the coperto product with no variation or note */
function copertoLineOf(
  lines: TicketLine[],
  menuItemId: string,
): TicketLine | undefined {
  return lines.find(
    (l) =>
      l.menuItemId === menuItemId &&
      l.modifiers.length === 0 &&
      !l.notes?.length,
  );
}

/** The dish as the menu sells it: nothing changed on it */
function isPlain(l: TicketLine): boolean {
  return (
    l.modifiers.length === 0 &&
    !l.notes?.length &&
    !l.customName &&
    !l.customSpec &&
    !l.priceOverridden
  );
}

/** The line a "−" next to a dish in the menu takes one from: its plain row;
 *  failing that, the dish's newest row */
export function lineToDecrement(
  lines: TicketLine[],
  menuItemId: string,
): TicketLine | undefined {
  const ofDish = lines.filter((l) => l.menuItemId === menuItemId);
  return ofDish.find(isPlain) ?? ofDish.at(-1);
}

export { calcTotals };
export type { TicketTotals } from "@/lib/money";

export type TicketMode = "table" | "takeaway";

export interface TicketState {
  mode: TicketMode;
  /** Table the ticket belongs to (table mode); null = no table selected yet */
  tableId: string | null;
  tableName: string | null;
  /** Split label within the table (e.g. "1", "Gino"); null = whole table */
  subtable: string | null;
  /** Open take-away order being amended; null = new take-away not yet sent */
  takeawayOrderId: string | null;
  takeawayName: string | null;
  lines: TicketLine[];
  /** Unsent lines stashed per target (draftKey) — switching away from a
   * table/split/take-away preserves its pending items; switching back
   * restores them instantly. */
  drafts: Record<string, TicketLine[]>;
  /** Guest count answered for a check that does not exist in the database
   * yet, stashed per target like the lines are. A dine-in order is created
   * lazily on the first send, so the number has to live somewhere until then. */
  draftCovers: Record<string, number>;
  /** Parked rows this device has resumed (targetKey → parked_orders.id): while
   * one is here the lines are ours to save and send */
  claims: Record<string, string>;
  setClaim: (key: string, parkedId: string | null) => void;
  /** Forget a target's unsent lines altogether (they now live in the database,
   * or belong to another device), so no stash can bring them back */
  dropTarget: (key: string) => void;
  /** Same for every target whose key starts so: a whole table, a take-away */
  dropTargets: (prefix: string) => void;
  /** Put a parked order's lines back on their target, ahead of local ones */
  restoreTarget: (
    key: string,
    lines: TicketLine[],
    covers: number | null,
  ) => void;

  /** Switch dine-in / take-away; the in-progress ticket is stashed as a draft */
  setMode: (mode: TicketMode) => void;
  /** Select a table; the previous target's pending lines become its draft */
  setTable: (tableId: string, tableName: string) => void;
  /** Switch split within the current table; pending lines are stashed per split */
  setSubtable: (subtable: string | null) => void;
  /** Target a take-away: an existing open order, or a new customer name */
  setTakeaway: (orderId: string | null, name: string) => void;
  /** One more piece of a dish, on the row of the pieces just like it or on a
   * new one. `change` is what the variation form chose: the piece goes on the
   * order already varied. */
  addItem: (
    item: Pick<MenuItem, "id" | "name" | "price"> & {
      ingredients?: string | null;
      codice?: string | null;
      is_coperto?: boolean;
    },
    change?: PieceChange,
  ) => void;
  /** The covers prompt's answer, as a ticket line: the pending coperto line
   * becomes `quantity` — added at the top so it reads (and prints) first,
   * removed at 0. Only the plain line is touched, never one carrying notes. */
  setCopertoLine: (
    item: Pick<MenuItem, "id" | "name" | "price">,
    quantity: number,
  ) => void;
  /** Put ready-made lines on the ticket (su misura, AI "Scrivi l'ordine") */
  addLines: (lines: Omit<TicketLine, "lineId">[]) => void;
  removeItem: (lineId: string) => void;
  /** Quantities below 1 remove the line */
  setQuantity: (lineId: string, quantity: number) => void;
  /** Override pending lines' BASE price, by lineId, for this ticket only. All
   * at once: a row repriced on its own could join a row still to be priced. */
  setLinePrices: (prices: Record<string, number>) => void;
  /** Change a whole pending line from the variation form: ingredients, notes
   * and price in one go. The charged price re-derives from the modifiers. */
  editLine: (lineId: string, change: PieceChange) => void;
  /** Record how many guests the current target is for, before its order
   * exists. Once it does, orders.covers is the truth and this is dropped. */
  setDraftCovers: (covers: number) => void;
  /** Drop pending lines AND their draft (after Send to Kitchen). The draft
   * guest count survives: until the new order has been re-fetched it is the
   * only answer on record, and dropping it here re-opened the covers prompt
   * the moment the first round went out. */
  clearLines: () => void;
  /** Forget the current target's draft guest count, once its order exists
   * and owns the number (orders.covers) */
  dropDraftCovers: () => void;
  clearTicket: () => void;
}

const EMPTY_TARGET = {
  tableId: null,
  tableName: null,
  subtable: null,
  takeawayOrderId: null,
  takeawayName: null,
  lines: [] as TicketLine[],
};

type TargetFields = Pick<
  TicketState,
  "mode" | "tableId" | "subtable" | "takeawayOrderId" | "takeawayName"
>;

/** Stable identity of the current ticket target; null = nothing selected */
export function targetKey(s: TargetFields): string | null {
  if (s.mode === "table") {
    return s.tableId ? `t:${s.tableId}:${s.subtable ?? ""}` : null;
  }
  if (s.takeawayOrderId) return `ta:${s.takeawayOrderId}`;
  return s.takeawayName ? `ta-new:${s.takeawayName}` : null;
}

/** Stash the outgoing target's pending lines, then restore the draft (if
 * any) of the target described by `patch`. */
function stashAndRestore(
  state: TicketState,
  patch: Partial<TicketState>,
): Partial<TicketState> {
  const drafts = { ...state.drafts };
  const prevKey = targetKey(state);
  if (prevKey) {
    if (state.lines.length > 0) drafts[prevKey] = state.lines;
    else delete drafts[prevKey];
  }
  const nextKey = targetKey({ ...state, ...patch });
  return {
    ...patch,
    drafts,
    lines: nextKey ? (drafts[nextKey] ?? []) : [],
  };
}

export const useTicketStore = create<TicketState>((set) => ({
  mode: "table",
  ...EMPTY_TARGET,
  drafts: {},
  draftCovers: {},
  claims: {},

  setClaim: (key, parkedId) =>
    set((state) => {
      // unchanged must stay the same object: the checkpoint effect watches it
      if ((state.claims[key] ?? null) === parkedId) return state;
      const claims = { ...state.claims };
      if (parkedId) claims[key] = parkedId;
      else delete claims[key];
      return { claims };
    }),

  dropTarget: (key) =>
    set((state) => {
      const drafts = { ...state.drafts };
      const draftCovers = { ...state.draftCovers };
      const claims = { ...state.claims };
      delete drafts[key];
      delete draftCovers[key];
      delete claims[key];
      return {
        drafts,
        draftCovers,
        claims,
        ...(targetKey(state) === key ? { lines: [] } : {}),
      };
    }),

  dropTargets: (prefix) => {
    const s = useTicketStore.getState();
    const current = targetKey(s);
    const keys = [...Object.keys(s.drafts), ...(current ? [current] : [])];
    for (const key of keys) if (key.startsWith(prefix)) s.dropTarget(key);
  },

  restoreTarget: (key, parked, covers) =>
    set((state) => {
      const current = targetKey(state) === key;
      const all = current ? state.lines : (state.drafts[key] ?? []);
      const local = parked.some((l) => l.coperto)
        ? all.filter((l) => !l.coperto)
        : all;
      const lines = tidy([
        ...parked.map((l) => ({ ...l, lineId: nextLineId() })),
        ...local,
      ]);
      return {
        ...(current
          ? { lines }
          : { drafts: { ...state.drafts, [key]: lines } }),
        ...(covers == null
          ? {}
          : { draftCovers: { ...state.draftCovers, [key]: covers } }),
      };
    }),

  setMode: (mode) =>
    set((state) =>
      state.mode === mode
        ? {}
        : stashAndRestore(state, { mode, ...EMPTY_TARGET }),
    ),

  setTable: (tableId, tableName) =>
    set((state) =>
      state.mode === "table" && state.tableId === tableId
        ? { tableName }
        : stashAndRestore(state, {
            mode: "table",
            ...EMPTY_TARGET,
            tableId,
            tableName,
          }),
    ),

  setSubtable: (subtable) =>
    set((state) =>
      state.subtable === subtable ? {} : stashAndRestore(state, { subtable }),
    ),

  setTakeaway: (orderId, name) =>
    set((state) => {
      if (
        state.mode === "takeaway" &&
        state.takeawayOrderId === orderId &&
        state.takeawayName === name
      ) {
        return {};
      }
      // First send promotes a new-customer ticket to its created order:
      // same target, keep the lines and retire the "new" draft key.
      if (
        state.mode === "takeaway" &&
        state.takeawayOrderId === null &&
        orderId !== null &&
        state.takeawayName === name
      ) {
        const drafts = { ...state.drafts };
        delete drafts[`ta-new:${name}`];
        return { takeawayOrderId: orderId, drafts };
      }
      return stashAndRestore(state, {
        mode: "takeaway",
        ...EMPTY_TARGET,
        takeawayOrderId: orderId,
        takeawayName: name,
      });
    }),

  addItem: (item, change) =>
    set((state) => {
      const plain: TicketLine = {
        lineId: nextLineId(),
        menuItemId: item.id,
        name: item.name,
        ingredients: item.ingredients ?? null,
        codice: item.codice ?? null,
        unitPrice: item.price,
        quantity: 1,
        modifiers: [],
        ...(item.is_coperto ? { coperto: true } : {}),
      };
      return {
        lines: tidy([
          ...state.lines,
          change ? applyChange(plain, change) : plain,
        ]),
      };
    }),

  setCopertoLine: (item, quantity) =>
    set((state) => {
      const existing = copertoLineOf(state.lines, item.id);
      if (quantity <= 0) {
        return existing
          ? { lines: state.lines.filter((l) => l.lineId !== existing.lineId) }
          : {};
      }
      if (existing) {
        return {
          lines: state.lines.map((l) =>
            l.lineId === existing.lineId ? { ...l, quantity } : l,
          ),
        };
      }
      return {
        lines: [
          {
            lineId: nextLineId(),
            menuItemId: item.id,
            name: item.name,
            ingredients: null,
            unitPrice: item.price,
            quantity,
            modifiers: [],
            coperto: true,
          },
          ...state.lines,
        ],
      };
    }),

  addLines: (lines) =>
    set((state) => ({
      lines: tidy([
        ...state.lines,
        ...lines.map((l) => ({ ...l, lineId: nextLineId() })),
      ]),
    })),

  removeItem: (lineId) =>
    set((state) => ({
      lines: state.lines.filter((l) => l.lineId !== lineId),
    })),

  setQuantity: (lineId, quantity) =>
    set((state) => ({
      lines:
        quantity < 1
          ? state.lines.filter((l) => l.lineId !== lineId)
          : state.lines.map((l) =>
              l.lineId === lineId ? { ...l, quantity } : l,
            ),
    })),

  setLinePrices: (prices) =>
    set((state) => ({
      lines: tidy(
        state.lines.map((l) =>
          l.lineId in prices ? withPrice(l, prices[l.lineId]) : l,
        ),
      ),
    })),

  editLine: (lineId, change) =>
    set((state) => ({
      lines: tidy(
        state.lines.map((l) =>
          l.lineId === lineId ? applyChange(l, change) : l,
        ),
      ),
    })),

  setDraftCovers: (covers) =>
    set((state) => {
      const key = targetKey(state);
      if (!key) return {};
      return { draftCovers: { ...state.draftCovers, [key]: covers } };
    }),

  clearLines: () =>
    set((state) => {
      const drafts = { ...state.drafts };
      const key = targetKey(state);
      if (key) delete drafts[key];
      return { lines: [], drafts };
    }),

  dropDraftCovers: () =>
    set((state) => {
      const key = targetKey(state);
      if (!key || !(key in state.draftCovers)) return {};
      // the order now exists and owns its covers; a stale draft here would
      // shadow a number the waiter has since corrected on the bill
      const draftCovers = { ...state.draftCovers };
      delete draftCovers[key];
      return { draftCovers };
    }),

  clearTicket: () =>
    set((state) => stashAndRestore(state, { ...EMPTY_TARGET })),
}));

/** A target's unsent lines and covers, wherever they sit: on the ticket if it
 * is the current one (its stash is then stale), else in the stash */
export function linesFor(
  s: TicketState,
  key: string,
): { lines: TicketLine[]; covers: number | null } {
  return {
    lines: targetKey(s) === key ? s.lines : (s.drafts[key] ?? []),
    covers: s.draftCovers[key] ?? null,
  };
}

/** Targets with something not sent yet. A "ta-new:" target has no order to
 * park against (both UIs create the order first), so it is left out. */
export function unsentKeys(s: TicketState): string[] {
  const keys = new Set(Object.keys(s.drafts));
  const current = targetKey(s);
  if (current) keys.add(current);
  return Array.from(keys).filter(
    (k) => !k.startsWith("ta-new:") && linesFor(s, k).lines.length > 0,
  );
}

/**
 * Guest count answered for the current target but not yet persisted, or null
 * when nobody has been asked. Exported as a hook because targetKey needs the whole target:
 * callers should never have to rebuild the target's identity themselves.
 */
export function useDraftCovers(): number | null {
  return useTicketStore((s) => {
    const key = targetKey(s);
    return key ? (s.draftCovers[key] ?? null) : null;
  });
}
