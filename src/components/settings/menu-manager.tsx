"use client";

import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Ban,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { formatMoney } from "@/lib/constants";
import {
  createMenuItem,
  deleteMenuItem,
  setMenuItemIngredients,
  updateMenuItem,
  updateMenuItems,
  type MenuItemWithIngredients,
} from "@/lib/settings-api";
import type {
  Category,
  Ingredient,
  Printer,
} from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { buildHaystack, normalize, tokenize } from "@/lib/menu-search";
import { CategoryPicker } from "./category-picker";
import { CategoriesTab } from "./menu/categories-tab";
import { IngredientsTab } from "./menu/ingredients-tab";
import { LineNotesTab } from "./menu/line-notes-tab";
import { parseCost } from "./menu/parse-cost";
import { ConfirmDeleteDialog } from "./shared/confirm-delete-dialog";
import { cn } from "@/lib/utils";

export const MENU_TABS = ["items", "categories", "ingredients", "notes"] as const;
export type MenuTab = (typeof MENU_TABS)[number];

interface MenuManagerProps {
  /** Which tab of the page is open; this stays mounted so Voci keeps its search */
  tab: MenuTab;
  categories: Category[];
  items: MenuItemWithIngredients[];
  ingredients: Ingredient[];
  printers: Printer[];
  onChanged: () => Promise<void>;
}

/** How many result rows to render before asking for a "show more" click. */
const PAGE_SIZE = 50;

export function MenuManager({
  tab,
  categories,
  items,
  ingredients,
  printers,
  onChanged,
}: MenuManagerProps) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] =
    useState<MenuItemWithIngredients | null>(null);
  const [dialogCategoryId, setDialogCategoryId] = useState("");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const deferredQuery = useDeferredValue(query);

  async function run(action: () => Promise<void>, success: string): Promise<boolean> {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(success);
      return true;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.somethingWrong"));
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Multi-select for bulk edits. Cleared whenever the visible set changes (see
  // the effect below), so an action can only ever reach rows the user just saw
  // — selecting every pizza, switching to Bruschette and hitting a toggle must
  // not silently rewrite the pizzas too.
  const [selected, setSelected] = useState<Set<string>>(new Set());

  function toggleSelected(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /** Same field applied to every selected row, in one request per chunk.
   * Deliberately not routed through `run`: the selection has to survive a
   * failure so the user can retry without picking everything again. */
  async function bulkUpdate(
    fields: Parameters<typeof updateMenuItems>[1],
    success: string,
  ) {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    setBusy(true);
    try {
      await updateMenuItems(ids, fields);
      await onChanged();
      setSelected(new Set());
      toast.success(success);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.somethingWrong"));
    } finally {
      setBusy(false);
    }
  }

  function openCreate(categoryId: string) {
    setEditingItem(null);
    setDialogCategoryId(categoryId);
    setDialogOpen(true);
  }

  function openEdit(item: MenuItemWithIngredients) {
    setEditingItem(item);
    setDialogCategoryId(item.category_id);
    setDialogOpen(true);
  }

  // Pre-normalised codice + name + ingredients per item, so keystrokes only scan strings
  const searchIndex = useMemo(
    () =>
      items.map((item) => ({
        item,
        haystack: buildHaystack([
          item.codice,
          item.name,
          ...item.ingredients.map((g) => g.name),
        ]),
      })),
    [items],
  );

  const categoryRank = useMemo(
    () => new Map(categories.map((c, i) => [c.id, i])),
    [categories],
  );

  const categoryStats = useMemo(() => {
    const stats = new Map<string, { total: number; off: number }>();
    for (const item of items) {
      const s = stats.get(item.category_id) ?? { total: 0, off: 0 };
      s.total += 1;
      if (!item.is_available) s.off += 1;
      stats.set(item.category_id, s);
    }
    return stats;
  }, [items]);

  const words = useMemo(
    () => tokenize(deferredQuery),
    [deferredQuery],
  );

  const results = useMemo(() => {
    let rows = searchIndex;
    if (categoryFilter !== "all")
      rows = rows.filter((r) => r.item.category_id === categoryFilter);
    if (words.length > 0)
      rows = rows.filter((r) => words.every((w) => r.haystack.includes(w)));
    // an exact codice goes on top, or "12" would be buried under "1201", "1202"…
    const code = normalize(deferredQuery);
    const exactCode = (i: MenuItemWithIngredients) =>
      code !== "" && normalize(i.codice ?? "") === code ? 0 : 1;
    return rows
      .map((r) => r.item)
      .sort(
        (a, b) =>
          exactCode(a) - exactCode(b) ||
          (categoryRank.get(a.category_id) ?? 0) -
            (categoryRank.get(b.category_id) ?? 0) ||
          a.sort_order - b.sort_order ||
          a.name.localeCompare(b.name),
      );
  }, [searchIndex, categoryFilter, words, deferredQuery, categoryRank]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
    setSelected(new Set());
  }, [deferredQuery, categoryFilter]);

  const browsing = words.length > 0 || categoryFilter !== "all";
  const visible = results.slice(0, visibleCount);
  const allResultsSelected =
    results.length > 0 && results.every((r) => selected.has(r.id));
  const categoryName = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? "";

  return (
    <>
      {tab === "items" && (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <UtensilsCrossed className="h-5 w-5" /> {t("menu.menuTitle")}
            </CardTitle>
            <Button
              className="h-10"
              disabled={busy || categories.length === 0}
              onClick={() =>
                openCreate(
                  categoryFilter !== "all"
                    ? categoryFilter
                    : (categories[0]?.id ?? ""),
                )
              }
            >
              <Plus className="mr-1 h-4 w-4" /> {t("menu.newItem")}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("menu.searchPlaceholder")}
              className="h-12 pl-9 pr-10"
              autoFocus
              aria-label={t("menu.searchPlaceholder")}
            />
            {query && (
              <button
                type="button"
                aria-label={t("menu.clearSearchAria")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                onClick={() => setQuery("")}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            <CategoryChip
              active={categoryFilter === "all"}
              label={t("menu.allCategories")}
              count={items.length}
              onClick={() => setCategoryFilter("all")}
            />
            {categories.map((c) => (
              <CategoryChip
                key={c.id}
                active={categoryFilter === c.id}
                label={c.name}
                count={categoryStats.get(c.id)?.total ?? 0}
                onClick={() =>
                  setCategoryFilter((cur) => (cur === c.id ? "all" : c.id))
                }
              />
            ))}
          </div>

          {browsing ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  {results.length === 1
                    ? t("menu.resultsOne")
                    : t("menu.resultsMany", { count: results.length })}
                </p>
                {results.length > 0 && (
                  <button
                    type="button"
                    className="text-sm font-medium text-primary hover:underline"
                    onClick={() =>
                      setSelected(
                        allResultsSelected
                          ? new Set()
                          : new Set(results.map((r) => r.id)),
                      )
                    }
                  >
                    {allResultsSelected
                      ? t("menu.clearSelection")
                      : t("menu.selectAllResults", { count: results.length })}
                  </button>
                )}
              </div>

              {selected.size > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 p-2">
                  <span className="px-1 text-sm font-medium">
                    {t("menu.selectedCount", { count: selected.size })}
                  </span>
                  <div className="ml-auto flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      className="h-10"
                      disabled={busy}
                      onClick={() =>
                        bulkUpdate(
                          { allows_variations: true },
                          t("menu.bulkVariationsOn", { count: selected.size }),
                        )
                      }
                    >
                      <Check className="mr-1 h-4 w-4" />
                      {t("menu.bulkAllowVariations")}
                    </Button>
                    <Button
                      variant="outline"
                      className="h-10"
                      disabled={busy}
                      onClick={() =>
                        bulkUpdate(
                          { allows_variations: false },
                          t("menu.bulkVariationsOff", { count: selected.size }),
                        )
                      }
                    >
                      <Ban className="mr-1 h-4 w-4" />
                      {t("menu.bulkBlockVariations")}
                    </Button>
                    <Button
                      variant="outline"
                      className="h-10"
                      disabled={busy}
                      onClick={() =>
                        bulkUpdate(
                          { is_available: true },
                          t("menu.bulkOnMenu", { count: selected.size }),
                        )
                      }
                    >
                      {t("menu.onMenu")}
                    </Button>
                    <Button
                      variant="outline"
                      className="h-10"
                      disabled={busy}
                      onClick={() =>
                        bulkUpdate(
                          { is_available: false },
                          t("menu.bulkOffMenu", { count: selected.size }),
                        )
                      }
                    >
                      {t("menu.offMenu")}
                    </Button>
                    <Button
                      variant="ghost"
                      className="h-10"
                      disabled={busy}
                      onClick={() => setSelected(new Set())}
                    >
                      {t("menu.clearSelection")}
                    </Button>
                  </div>
                </div>
              )}
              {results.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {t("menu.noResults")}
                </p>
              )}
              <div>
                {visible.map((item, idx) => {
                  const showHeader =
                    categoryFilter === "all" &&
                    (idx === 0 ||
                      visible[idx - 1].category_id !== item.category_id);
                  return (
                    <div key={item.id}>
                      {showHeader && (
                        <div
                          className={cn(
                            "pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground",
                            idx === 0 && "pt-0",
                          )}
                        >
                          {categoryName(item.category_id)}
                        </div>
                      )}
                      {!showHeader && idx > 0 && <Separator className="my-1" />}
                      <ItemRow
                        item={item}
                        busy={busy}
                        run={run}
                        onEdit={openEdit}
                        selected={selected.has(item.id)}
                        onToggleSelect={toggleSelected}
                      />
                    </div>
                  );
                })}
              </div>
              {results.length > visibleCount && (
                <Button
                  variant="outline"
                  className="h-12"
                  onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                >
                  {t("menu.showMore", {
                    count: Math.min(PAGE_SIZE, results.length - visibleCount),
                  })}
                </Button>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <Search className="h-6 w-6 text-muted-foreground/50" />
              <p className="max-w-sm text-sm text-muted-foreground">
                {t("menu.searchHint")}
              </p>
            </div>
          )}
        </CardContent>
      </Card>
      )}

      {tab === "categories" && (
        <CategoriesTab
          categories={categories}
          printers={printers}
          stats={categoryStats}
          busy={busy}
          run={run}
          onChanged={onChanged}
        />
      )}

      {tab === "ingredients" && (
        <IngredientsTab
          ingredients={ingredients}
          items={items}
          categories={categories}
          busy={busy}
          run={run}
        />
      )}

      {tab === "notes" && <LineNotesTab categories={categories} />}

      <MenuItemDialog
        open={dialogOpen}
        item={editingItem}
        defaultCategoryId={dialogCategoryId}
        categories={categories}
        ingredients={ingredients}
        printers={printers}
        items={items}
        onClose={() => setDialogOpen(false)}
        onSaved={onChanged}
      />
    </>
  );
}

function CategoryChip({
  active,
  label,
  count,
  onClick,
}: {
  active: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "text-muted-foreground hover:bg-accent",
      )}
    >
      {label}
      <span
        className={cn(
          "ml-1.5 text-xs",
          active ? "text-primary-foreground/80" : "text-muted-foreground",
        )}
      >
        {count}
      </span>
    </button>
  );
}

function ItemRow({
  item,
  busy,
  run,
  onEdit,
  selected,
  onToggleSelect,
}: {
  item: MenuItemWithIngredients;
  busy: boolean;
  run: (action: () => Promise<void>, success: string) => Promise<boolean>;
  onEdit: (item: MenuItemWithIngredients) => void;
  selected: boolean;
  onToggleSelect: (id: string) => void;
}) {
  const t = useT();
  const [confirmOpen, setConfirmOpen] = useState(false);
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-md py-1.5",
        selected && "bg-primary/5",
      )}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label={t("menu.selectItemAria", { name: item.name })}
        onClick={() => onToggleSelect(item.id)}
        className={cn(
          "flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors",
          selected
            ? "border-primary bg-primary text-primary-foreground"
            : "border-input hover:border-foreground/40",
        )}
      >
        {selected && <Check className="h-3.5 w-3.5" />}
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {item.codice && (
            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
              {item.codice}
            </span>
          )}
          <span className="truncate font-medium">{item.name}</span>
          {item.is_custom && (
            <span
              title={t("ai.analytics.customBadgeHint")}
              className="shrink-0 rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-xs font-medium text-amber-700"
            >
              {t("ai.analytics.customBadge")}
            </span>
          )}
        </div>
        <div className="truncate text-xs text-muted-foreground">
          {item.ingredients.length > 0
            ? item.ingredients.map((g) => g.name).join(" · ")
            : t("menu.noIngredientsListed")}
        </div>
      </div>
      <span className="shrink-0 text-sm font-semibold tabular-nums">
        {formatMoney(item.price)}
      </span>
      <button
        type="button"
        disabled={busy}
        title={t("menu.toggleOnMenuHint")}
        onClick={() =>
          run(
            () =>
              updateMenuItem(item.id, {
                is_available: !item.is_available,
              }),
            item.is_available
              ? t("menu.itemTakenOff", { name: item.name })
              : t("menu.itemBackOn", { name: item.name }),
          )
        }
        className={cn(
          "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50",
          item.is_available
            ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-700"
            : "border-foreground/20 bg-muted text-muted-foreground",
        )}
      >
        {item.is_available ? t("menu.onMenu") : t("menu.offMenu")}
      </button>
      <Button
        variant="ghost"
        size="icon"
        className="h-10 w-10 shrink-0"
        aria-label={t("menu.editItemAria", { name: item.name })}
        disabled={busy}
        onClick={() => onEdit(item)}
      >
        <Pencil className="h-4 w-4" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="h-10 w-10 shrink-0 text-muted-foreground"
        aria-label={t("menu.deleteItemAria", { name: item.name })}
        disabled={busy}
        onClick={() => setConfirmOpen(true)}
      >
        <Trash2 className="h-4 w-4" />
      </Button>
      <ConfirmDeleteDialog
        open={confirmOpen}
        title={t("menu.confirmDeleteTitle", { name: item.name })}
        confirmLabel={t("menu.deleteItemAria", { name: item.name })}
        busy={busy}
        onClose={() => setConfirmOpen(false)}
        onConfirm={async () => {
          await run(
            () => deleteMenuItem(item.id),
            t("menu.nameDeleted", { name: item.name }),
          );
        }}
      />
    </div>
  );
}

function MenuItemDialog({
  open,
  item,
  defaultCategoryId,
  categories,
  ingredients,
  printers,
  items,
  onClose,
  onSaved,
}: {
  open: boolean;
  item: MenuItemWithIngredients | null;
  defaultCategoryId: string;
  categories: Category[];
  ingredients: Ingredient[];
  printers: Printer[];
  items: MenuItemWithIngredients[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = useT();
  const [name, setName] = useState("");
  const [printName, setPrintName] = useState("");
  const [price, setPrice] = useState("");
  const [codice, setCodice] = useState("");
  const [cost, setCost] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [ingredientIds, setIngredientIds] = useState<string[]>([]);
  const [allowsVariations, setAllowsVariations] = useState(false);
  const [ingredientFilter, setIngredientFilter] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(item?.name ?? "");
    setPrintName(item?.print_name ?? "");
    setPrice(item ? item.price.toFixed(2) : "");
    setCodice(item?.codice ?? "");
    setCost(item?.cost == null ? "" : Number(item.cost).toFixed(2));
    setCategoryId(item?.category_id ?? defaultCategoryId);
    setIngredientIds(item ? item.ingredients.map((g) => g.id) : []);
    setAllowsVariations(item?.allows_variations ?? false);
    setIngredientFilter("");
  }, [open, item, defaultCategoryId]);

  // Selected chips always stay visible; the filter only narrows the rest
  const MAX_UNSELECTED = 40;
  const pickerIngredients = useMemo(() => {
    const f = normalize(ingredientFilter.trim());
    const selectedSet = new Set(ingredientIds);
    const selected = ingredients.filter((g) => selectedSet.has(g.id));
    const unselected = ingredients.filter(
      (g) => !selectedSet.has(g.id) && (!f || normalize(g.name).includes(f)),
    );
    return { selected, unselected };
  }, [ingredients, ingredientIds, ingredientFilter]);

  // Codes are not unique in the DB (legacy register duplicates exist), but a
  // new duplicate is almost always a typo: warn live, block on save unless the
  // item already had this same code. "05" and "5" count as the same code.
  const codeKey = (c: string | null | undefined) => {
    const v = (c ?? "").trim();
    return /^\d+$/.test(v) ? String(Number(v)) : v.toLowerCase();
  };
  const codeTakenBy = useMemo(() => {
    const k = codeKey(codice);
    if (!k) return [];
    return items.filter((i) => i.id !== item?.id && codeKey(i.codice) === k);
  }, [codice, items, item]);
  const codeUnchanged = !!item && codeKey(item.codice) === codeKey(codice);
  const codeBlocked = codeTakenBy.length > 0 && !codeUnchanged;

  function toggleIngredient(id: string) {
    setIngredientIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    const parsedPrice = parseFloat(price);
    if (!trimmed) {
      toast.error(t("menu.itemNameRequired"));
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toast.error(t("menu.validPrice"));
      return;
    }
    if (!categoryId) {
      toast.error(t("menu.pickCategory"));
      return;
    }
    const parsedCost = parseCost(cost);
    if (parsedCost === undefined) {
      toast.error(t("ai.analytics.validCost"));
      return;
    }

    if (codeBlocked) {
      toast.error(t("menu.codeTaken", { code: codice.trim(), name: codeTakenBy[0].name }));
      return;
    }

    const trimmedCodice = codice.trim() || null;
    const trimmedPrintName = printName.trim() || null;
    setBusy(true);
    try {
      let itemId = item?.id;
      if (itemId) {
        await updateMenuItem(itemId, {
          name: trimmed,
          price: parsedPrice,
          category_id: categoryId,
          codice: trimmedCodice,
          print_name: trimmedPrintName,
          allows_variations: allowsVariations,
          cost: parsedCost,
        });
      } else {
        const maxSort = Math.max(
          0,
          ...items
            .filter((i) => i.category_id === categoryId)
            .map((i) => i.sort_order),
        );
        itemId = await createMenuItem({
          categoryId,
          name: trimmed,
          price: parsedPrice,
          sortOrder: maxSort + 1,
          // the DB trigger sets the category's printer
          targetPrinterId: null,
          codice: trimmedCodice,
          printName: trimmedPrintName,
          allowsVariations,
          cost: parsedCost,
        });
      }
      await setMenuItemIngredients(itemId, ingredientIds);
      await onSaved();
      toast.success(t("menu.nameSaved", { name: trimmed }));
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("floor.couldNotSave"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {item ? t("menu.editItemTitle", { name: item.name }) : t("menu.newItem")}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid gap-2">
            <Label htmlFor="item-name">{t("menu.name")}</Label>
            <Input
              id="item-name"
              className="h-12"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("menu.namePlaceholderItem")}
              autoFocus
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="item-print-name">{t("menu.printName")}</Label>
            <Input
              id="item-print-name"
              className="h-12"
              value={printName}
              onChange={(e) => setPrintName(e.target.value)}
              placeholder={name.trim() || t("menu.printNamePlaceholder")}
            />
            <p className="text-xs text-muted-foreground">{t("menu.printNameHint")}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="item-price">{t("menu.price")}</Label>
              <Input
                id="item-price"
                className="h-12"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div className="grid gap-2">
              <Label>{t("menu.category")}</Label>
              <CategoryPicker
                categories={categories}
                value={categoryId}
                onChange={setCategoryId}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="item-codice">{t("menu.code")}</Label>
              <Input
                id="item-codice"
                className="h-12"
                value={codice}
                onChange={(e) => setCodice(e.target.value)}
                placeholder={t("menu.codePlaceholder")}
                inputMode="numeric"
              />
              {codeTakenBy.length > 0 && (
                <p
                  role="alert"
                  className={codeBlocked ? "text-sm text-destructive" : "text-sm text-muted-foreground"}
                >
                  {t("menu.codeTakenInline", {
                    names: codeTakenBy.map((i) => i.name).join(", "),
                  })}
                </p>
              )}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="item-cost">{t("ai.analytics.costLabel")}</Label>
              <Input
                id="item-cost"
                className="h-12"
                type="number"
                min={0}
                step="0.01"
                inputMode="decimal"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="—"
              />
            </div>
            <p className="col-span-2 -mt-2 text-xs text-muted-foreground">
              {t("ai.analytics.costHelp")}
            </p>
          </div>

          <div className="grid gap-2">
            <Label>{t("menu.printsTo")}</Label>
            <div className="flex h-12 items-center rounded-md border bg-muted/40 px-3 text-sm">
              {(() => {
                const pid = categories.find((c) => c.id === categoryId)
                  ?.target_printer_id;
                const printer = printers.find((p) => p.id === pid);
                return printer
                  ? t("menu.printerOption", {
                      name: printer.name,
                      type: printer.printer_type,
                    })
                  : t("menu.noPrinterOption");
              })()}
            </div>
            <p className="-mt-1 text-xs text-muted-foreground">
              {t("menu.printsToFromCategory")}
            </p>
          </div>

          <div className="grid gap-2">
            <Label>{t("menu.ingredientsLabel")}</Label>
            {ingredients.length > MAX_UNSELECTED && (
              <Input
                value={ingredientFilter}
                onChange={(e) => setIngredientFilter(e.target.value)}
                placeholder={t("menu.filterIngredientsPlaceholder")}
                className="h-12"
                aria-label={t("menu.filterIngredientsPlaceholder")}
              />
            )}
            <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
              {ingredients.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  {t("menu.noIngredientsDefinedYet")}
                </p>
              )}
              {[
                ...pickerIngredients.selected,
                ...pickerIngredients.unselected.slice(0, MAX_UNSELECTED),
              ].map((g) => {
                const active = ingredientIds.includes(g.id);
                return (
                  <button
                    key={g.id}
                    type="button"
                    disabled={busy}
                    onClick={() => toggleIngredient(g.id)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50",
                      active
                        ? "border-primary bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-accent",
                    )}
                  >
                    {g.name}
                  </button>
                );
              })}
              {pickerIngredients.unselected.length > MAX_UNSELECTED && (
                <span className="self-center text-xs text-muted-foreground">
                  {t("menu.moreIngredients", {
                    count: pickerIngredients.unselected.length - MAX_UNSELECTED,
                  })}
                </span>
              )}
            </div>
          </div>

          <div className="grid gap-2">
            <Label>{t("menu.variations")}</Label>
            <button
              type="button"
              disabled={busy}
              aria-pressed={allowsVariations}
              onClick={() => setAllowsVariations((v) => !v)}
              className={cn(
                "inline-flex min-h-11 w-fit items-center gap-2 rounded-full border px-4 text-sm transition-colors disabled:opacity-50",
                allowsVariations
                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-600"
                  : "text-muted-foreground hover:bg-accent",
              )}
            >
              {allowsVariations ? (
                <Check className="h-4 w-4 shrink-0" />
              ) : (
                <Ban className="h-4 w-4 shrink-0" />
              )}
              {t("menu.allowsVariations")}
            </button>
            <p className="text-xs text-muted-foreground">
              {t("menu.allowsVariationsHelp")}
            </p>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              className="h-12"
              onClick={onClose}
              disabled={busy}
            >
              {t("common.cancel")}
            </Button>
            <Button type="submit" className="h-12 px-6" disabled={busy}>
              {busy
                ? t("common.saving")
                : item
                  ? t("printers.saveChanges")
                  : t("menu.createItem")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
