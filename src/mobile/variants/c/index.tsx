"use client";

import { ParkedCards } from "@/components/parked/parked-cards";
import { useEffect, useMemo, useRef, useState } from "react";
import { notesForCategory } from "@/lib/pos/variation-selection";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Minus, ReceiptText, Search, TriangleAlert, X } from "lucide-react";
import { CoversChip, CoversPrompt } from "@/components/order/covers-prompt";
import { CategoryFilterChip } from "@/components/menu/category-filter-chip";
import { categoryEmoji } from "@/lib/category-icons";
import { MenuList } from "@/components/menu/menu-list";
import { updateOrderCovers } from "@/lib/api";
import { CustomDishCard } from "@/components/menu/custom-dish-card";
import { useCustomDishSuggestion } from "@/hooks/use-custom-dish-suggestion";
import { useMenuData } from "@/hooks/use-menu-data";
import { useMenuSearch, useOrderedCounts } from "@/hooks/use-menu-search";
import { useOpenOrder } from "@/hooks/use-open-order";
import { useOrderActions } from "@/hooks/use-order-actions";
import { formatMoney } from "@/lib/constants";
import { useT } from "@/lib/i18n/use-translation";
import { calcTotals } from "@/lib/money";
import { makeMenuLabeller, type MenuItemView } from "@/lib/menu-display";
import { usePermission } from "@/stores/auth-store";
import {
  lineUnitPrice,
  useTicketStore,
  type SelectedModifier,
  type TicketLine,
  lineToDecrement,
  plainPendingCount,
} from "@/stores/ticket-store";
import { mRoutes } from "@/mobile/lib/routes";
import { useKeyboardInset } from "@/mobile/hooks/use-keyboard-inset";
import {
  useTakeawayTicketTarget,
  useTicketTarget,
} from "@/mobile/hooks/use-ticket-target";
import { PickupTimeControl } from "@/components/takeaway/pickup-time-control";
import { TakeawayCapacityBanner } from "@/components/takeaway/capacity-banner";
import { MHeader } from "@/mobile/components/m-header";
// the compact bottom sheet built for B fixes the same frictions here
import { VariationSheetB as VariationScreen } from "@/mobile/variants/b/order/variation-sheet";
import { TicketLinesSheet } from "@/mobile/components/ticket-lines";
import {
  TakeawayNameField,
  useTakeawayNameDraft,
} from "@/mobile/components/takeaway-name-field";
import type { OrderTarget } from "@/mobile/components/order-screen";
import { useUiTestRun } from "@/mobile/variants/ui-test";

/**
 * Variant C — "Veloce" (A/B/C UI test, 2026-12-11). Search first: the field
 * sits right under the header and takes a listino codice or a name, a tap on a
 * result adds one and hands the field back empty for the next code. Category
 * chips filter the list for whoever prefers to browse.
 *
 * Everything under the presentation — covers, send, review sheet, variations,
 * measuring points — is variant A's (src/mobile/components/order-screen.tsx),
 * so a round sent from here is the same round.
 */
export function OrderScreenC({ target }: { target: OrderTarget }) {
  const t = useT();
  const router = useRouter();
  const canTakeOrders = usePermission("take_orders");
  const canOverridePrice = usePermission("override_price");

  const takeaway = target.kind === "takeaway";
  const tableId = target.kind === "table" ? target.tableId : "";
  const subtable = target.kind === "table" ? target.subtable : null;

  const { categories, items, variations, tables, loading, error } =
    useMenuData();
  const table = tables.find((x) => x.id === tableId);
  useTicketTarget(tableId, takeaway ? undefined : table?.name, subtable);
  useTakeawayTicketTarget(
    target.kind === "takeaway" ? target.orderId : null,
    target.kind === "takeaway" ? target.name : "",
  );
  // the customer name, editable at "Rivedi" (null for a table)
  const nameDraft = useTakeawayNameDraft(target);

  const backHref =
    target.kind === "takeaway"
      ? mRoutes.bill(target.orderId)
      : mRoutes.table(tableId);

  const { openOrder, loaded, refresh } = useOpenOrder();
  const { send, pause, busy, covers, needsCovers } = useOrderActions({
    openOrder,
    openOrderLoaded: loaded,
    onOrderChanged: refresh,
  });

  const lines = useTicketStore((s) => s.lines);
  const addItem = useTicketStore((s) => s.addItem);
  const setLineModifiers = useTicketStore((s) => s.setLineModifiers);
  const setLinePrice = useTicketStore((s) => s.setLinePrice);
  const setDraftCovers = useTicketStore((s) => s.setDraftCovers);
  const setCopertoLine = useTicketStore((s) => s.setCopertoLine);
  const composeVariation = useTicketStore((s) => s.composeVariation);
  const setQuantity = useTicketStore((s) => s.setQuantity);

  const [ticketOpen, setTicketOpen] = useState(false);
  const [editLine, setEditLine] = useState<TicketLine | null>(null);
  const [composeItem, setComposeItem] = useState<MenuItemView | null>(null);
  // when the long-press sheet opened: a conversion is timed from here
  const composeOpenedAt = useRef(0);
  const [coversOpen, setCoversOpen] = useState(false);

  const {
    query,
    setQuery,
    results,
    matches,
    category,
    openCategory,
    clearCategory,
    categoryCounts,
  } = useMenuSearch(items, categories);
  const orderedCounts = useOrderedCounts();
  const suggestion = useCustomDishSuggestion(
    query,
    {
      categories,
      items,
      variations,
    },
    matches,
  );
  const keyboardInset = useKeyboardInset();
  const uiTest = useUiTestRun("order", takeaway ? null : (table?.name ?? null));
  const { mark } = uiTest;
  useEffect(() => {
    if (query.trim()) mark("search");
  }, [query, mark]);

  // C only: the search field, the category chip filter, and the last dish
  // added from a search (its row vanishes when the query clears, so the
  // feedback lives under the field instead)
  const inputRef = useRef<HTMLInputElement>(null);
  // the picked category lives in useMenuSearch: it narrows the search too
  const chip = category?.id ?? null;
  const [lastAdded, setLastAdded] = useState<MenuItemView | null>(null);
  const searching = query.trim().length > 0;
  const shown = results;
  const chipCategories = useMemo(
    () =>
      categories
        .filter((c) => (categoryCounts.get(c.id) ?? 0) > 0)
        // alphabetical, like CategoryPickList: the waiter hunts for a name
        .sort((a, b) =>
          a.name.localeCompare(b.name, "it", { sensitivity: "base" }),
        ),
    [categories, categoryCounts],
  );

  const pendingCount = lines.reduce((n, l) => n + l.quantity, 0);
  const pendingTotal = calcTotals(
    lines.map((l) => ({ unitPrice: lineUnitPrice(l), quantity: l.quantity })),
    openOrder?.order.tax_rate ?? undefined,
  ).total;

  const hasVariations = (menuItemId: string) => menuItemId in variations.byItem;
  const canEditLine = () => true;

  if (!canTakeOrders) {
    return (
      <>
        <MHeader title={t("pos.noAccessTitle")} backHref={backHref} />
        <div className="flex flex-col items-center gap-3 p-6 text-center">
          <TriangleAlert className="h-10 w-10 text-amber-500" />
          <p className="text-sm text-muted-foreground">
            {t("pos.noAccessBody")}
          </p>
        </div>
      </>
    );
  }

  async function handleCovers(next: number) {
    if (openOrder) {
      try {
        await updateOrderCovers(openOrder.order.id, next);
        await refresh();
      } catch (e) {
        toast.error(
          e instanceof Error ? e.message : t("pos.coversUpdateFailed"),
        );
        return;
      }
    } else {
      setDraftCovers(next);
      const coperto = items.find((i) => i.is_coperto);
      if (coperto) setCopertoLine(coperto, next);
    }
    setCoversOpen(false);
  }

  const labelOf = makeMenuLabeller(categories);

  function handleAdd(item: MenuItemView) {
    const label = labelOf(item);
    addItem({ ...item, name: label.title, ingredients: label.ingredients });
  }

  /** A tap on a result: add one; from a search, hand the field back empty
   * and focused for the next code (synchronously, inside the tap, so Android
   * keeps the keyboard up). Browsing taps leave the keyboard closed. */
  function handleTapAdd(item: MenuItemView) {
    handleAdd(item);
    if (searching) {
      setLastAdded(item);
      setQuery("");
      inputRef.current?.focus();
    }
  }

  function handleRemove(item: MenuItemView) {
    const line = lineToDecrement(lines, item.id);
    if (line) uiTest.checkQuickFix(item.id);
    uiTest.mark("listRemove");
    if (line) setQuantity(line.lineId, line.quantity - 1);
  }

  function handleCompose(
    item: MenuItemView,
    modifiers: SelectedModifier[],
    basePrice: number | null,
    notes: string[],
    quantity: number,
  ) {
    if (searching) {
      setLastAdded(item);
      setQuery("");
    }
    const available = plainPendingCount(lines, item.id);
    if (modifiers.length === 0 && notes.length === 0 && basePrice === null) {
      // nothing changed: N plain taps, or nothing when the dish is on the
      // order already (the sheet offered its pending pieces, not new ones)
      if (available === 0) for (let i = 0; i < quantity; i++) handleAdd(item);
      return;
    }
    const label = labelOf(item);
    composeVariation(
      { ...item, name: label.title, ingredients: label.ingredients ?? null },
      quantity,
      { modifiers, notes, basePrice },
    );
    if (available > 0) {
      uiTest.conversion(
        item.id,
        Date.now() - composeOpenedAt.current,
        Math.min(quantity, available),
        available,
      );
    }
  }

  async function handlePause() {
    if (nameDraft && !(await nameDraft.commit())) return;
    if (!(await pause())) return;
    setTicketOpen(false);
    router.push(takeaway ? mRoutes.takeaway() : mRoutes.table(tableId));
  }

  async function handleSend() {
    // the name first: the kitchen slip prints what the order row says
    if (nameDraft && !(await nameDraft.commit())) return;
    const sentLines = lines.length;
    const ok = await send();
    if (ok) {
      uiTest.finish(sentLines);
      setTicketOpen(false);
      router.push(backHref);
    }
  }

  const tableName = table?.name ?? "…";
  const title =
    target.kind === "takeaway"
      ? target.name || t("takeaway.unnamed", { number: target.number ?? "?" })
      : subtable
        ? `${tableName}/${subtable}`
        : /^\d+$/.test(tableName)
          ? t("uiab.c.table", { name: tableName })
          : tableName;
  const lastAddedCount = lastAdded ? (orderedCounts.get(lastAdded.id) ?? 0) : 0;

  return (
    <>
      <div
        className="flex min-h-0 flex-1 flex-col"
        style={keyboardInset ? { paddingBottom: keyboardInset } : undefined}
      >
        <MHeader
          title={title}
          backHref={backHref}
          action={
            takeaway ? (
              <PickupTimeControl
                orderId={openOrder?.order.id ?? null}
                pickupAt={openOrder?.order.pickup_at ?? null}
                onChanged={refresh}
                className="mr-2"
              />
            ) : (
              <CoversChip
                covers={covers}
                onClick={() => setCoversOpen(true)}
                className="mr-2"
              />
            )
          }
        />

        {/* Search, always there, at the top */}
        <div className="shrink-0 border-b bg-card px-2 pt-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={inputRef}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
                // no "Enter adds the only hit": the result list trails the
                // keystrokes, so a fast Enter could add the wrong dish
              }}
              placeholder={t("uiab.c.searchPlaceholder")}
              aria-label={t("uiab.c.searchAria")}
              className="h-12 w-full rounded-lg border bg-background pl-10 pr-12 text-base outline-none focus:ring-2 focus:ring-ring"
            />
            {query && (
              <button
                type="button"
                aria-label={t("uiab.c.clear")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Feedback for the last dish added from a search, with its undo */}
          {lastAdded && lastAddedCount > 0 && !searching ? (
            <div className="flex min-h-10 items-center gap-2 px-1 text-sm">
              <span className="min-w-0 flex-1 truncate">
                <span className="text-muted-foreground">
                  {t("uiab.c.lastAdded")}:{" "}
                </span>
                <span className="font-medium">{labelOf(lastAdded).title}</span>
              </span>
              <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-foreground">
                {lastAddedCount}
              </span>
              <button
                type="button"
                aria-label={t("uiab.c.removeOne")}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleRemove(lastAdded)}
                className="flex h-10 w-10 items-center justify-center rounded-lg border"
              >
                <Minus className="h-4 w-4" />
              </button>
            </div>
          ) : searching ? (
            <p className="px-1 py-2 text-xs tabular-nums text-muted-foreground">
              {t("pos.resultsCount", { count: shown.length })}
            </p>
          ) : null}

          {/* Picked category: it narrows the search too, until its X
              (user request 2026-12-11) */}
          {category && (
            <CategoryFilterChip
              name={category.name}
              onClear={clearCategory}
              className="mt-1 px-0"
            />
          )}
        </div>

        {takeaway && (
          <div className="px-3 pt-3">
            <TakeawayCapacityBanner openOrder={openOrder} onChanged={refresh} />
          </div>
        )}

        <ParkedCards
          {...(target.kind === "takeaway"
            ? { orderId: target.orderId }
            : { tableId, subtable })}
          tableName={table?.name}
          className="max-h-[45%] shrink-0 overflow-y-auto px-3 pt-3"
        />

        {error && (
          <p className="p-4 text-sm text-destructive">{t("m.loadFailed")}</p>
        )}
        {loading ? (
          <p className="p-4 text-muted-foreground">{t("common.loading")}</p>
        ) : (
          <>
            {suggestion && canTakeOrders && (
              <div className="max-h-[45%] shrink-0 overflow-y-auto border-b p-2">
                <CustomDishCard
                  proposal={suggestion}
                  onAdded={() => setQuery("")}
                />
              </div>
            )}
            {/* While typing, a tap on a row must not take focus from the
                field — that would close the keyboard between two codes. */}
            <div
              className="flex min-h-0 flex-1 flex-col"
              onMouseDown={(e) => {
                if (document.activeElement === inputRef.current) {
                  e.preventDefault();
                }
              }}
            >
              {!searching && !chip ? (
                <div
                  role="toolbar"
                  aria-label={t("uiab.c.categories")}
                  className="grid min-h-0 flex-1 auto-rows-min grid-cols-3 gap-2 overflow-y-auto p-2"
                >
                  {chipCategories.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openCategory(c.id)}
                      className="flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border bg-card px-1.5 py-1.5 text-center text-sm font-medium leading-tight active:bg-accent"
                    >
                      <span aria-hidden className="text-2xl leading-none">
                        {categoryEmoji(c.name)}
                      </span>
                      <span className="line-clamp-2">{c.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <MenuList
                  key={chip ?? "all"}
                  categories={categories}
                  items={shown}
                  counts={orderedCounts}
                  query={query}
                  variant="rows"
                  onAdd={handleTapAdd}
                  onRemove={handleRemove}
                  onLongPress={(item) => {
                    uiTest.mark("variation");
                    composeOpenedAt.current = Date.now();
                    setComposeItem(item);
                  }}
                />
              )}
            </div>
          </>
        )}

        {/* Cart bar: the bottom-most thing, so it owns the safe area; the
            keyboard inset above keeps it over an open keyboard. */}
        {pendingCount > 0 && (
          <div className="shrink-0 border-t bg-card p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTicketOpen(true)}
                className="flex min-h-14 flex-1 items-center justify-between gap-2 rounded-xl border px-4"
              >
                <span className="flex items-center gap-2 text-base font-medium">
                  <ReceiptText className="h-5 w-5" />
                  {t("m.itemsPending", { count: pendingCount })}
                </span>
                <span className="text-base font-semibold tabular-nums">
                  {formatMoney(pendingTotal)}
                </span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setTicketOpen(true)}
                className="min-h-14 rounded-xl bg-primary px-6 text-base font-semibold text-primary-foreground disabled:opacity-50"
              >
                {t("m.reviewBtn")}
              </button>
            </div>
          </div>
        )}
      </div>

      {ticketOpen && (
        <TicketLinesSheet
          onClose={() => setTicketOpen(false)}
          onEditModifiers={(l) => {
            uiTest.checkQuickFix(l.menuItemId);
            uiTest.mark("variation");
            setEditLine(l);
          }}
          canEditLine={canEditLine}
          total={pendingTotal}
          busy={busy}
          onSend={() => void handleSend()}
          onPause={() => void handlePause()}
          top={nameDraft && <TakeawayNameField draft={nameDraft} />}
        />
      )}

      {(coversOpen || needsCovers) && (
        <div className="fixed inset-0 z-50 flex flex-col justify-center bg-black/50 p-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
          <CoversPrompt
            initial={covers ?? table?.capacity ?? 2}
            busy={busy}
            onConfirm={(n) => void handleCovers(n)}
            onCancel={
              needsCovers
                ? () => {
                    setCoversOpen(false);
                    router.push(mRoutes.table(tableId));
                  }
                : () => setCoversOpen(false)
            }
          />
        </div>
      )}

      {editLine && (
        <VariationScreen
          itemName={editLine.name}
          basePrice={editLine.unitPrice}
          dishIngredients={variations.byItem[editLine.menuItemId] ?? []}
          pantry={variations.pantry}
          variationsAllowed={hasVariations(editLine.menuItemId)}
          canEditPrice={canOverridePrice}
          initialModifiers={editLine.modifiers}
          quickNotes={notesForCategory(
            variations.quickNotes,
            variations.noteCategories,
            variations.categoryByItem[editLine.menuItemId],
            editLine.notes ?? [],
          )}
          initialNotes={editLine.notes ?? []}
          onClose={() => setEditLine(null)}
          onConfirm={(mods, basePrice, notes) => {
            setLineModifiers(editLine.lineId, mods, notes);
            if (basePrice !== null) setLinePrice(editLine.lineId, basePrice);
          }}
        />
      )}

      {composeItem && (
        <VariationScreen
          mode="add"
          available={plainPendingCount(lines, composeItem.id)}
          itemName={labelOf(composeItem).title}
          basePrice={composeItem.price}
          dishIngredients={variations.byItem[composeItem.id] ?? []}
          pantry={variations.pantry}
          variationsAllowed={hasVariations(composeItem.id)}
          canEditPrice={canOverridePrice}
          quickNotes={notesForCategory(
            variations.quickNotes,
            variations.noteCategories,
            composeItem.category_id,
          )}
          onClose={() => setComposeItem(null)}
          onConfirm={(mods, basePrice, notes, quantity) =>
            handleCompose(composeItem, mods, basePrice, notes, quantity)
          }
        />
      )}
    </>
  );
}
