"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronRight, Plus } from "lucide-react";
import { IngredientPanel } from "@/components/settings/menu/ingredient-panel";
import { ConfirmDeleteDialog } from "@/components/settings/shared/confirm-delete-dialog";
import { ListSearch } from "@/components/settings/shared/list-search";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/constants";
import type { Category, Ingredient } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { dishesUsingIngredient } from "@/lib/ingredient-dishes";
import { filterByText } from "@/lib/settings/list";
import {
  createIngredient,
  deleteIngredient,
  updateIngredient,
  type MenuItemWithIngredients,
} from "@/lib/settings-api";

export function IngredientsTab({
  ingredients,
  items,
  categories,
  busy,
  run,
}: {
  ingredients: Ingredient[];
  items: MenuItemWithIngredients[];
  categories: Category[];
  busy: boolean;
  run: (action: () => Promise<void>, success: string) => Promise<boolean>;
}) {
  const t = useT();
  const [newIngredient, setNewIngredient] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Ingredient | null>(null);
  const open = ingredients.find((g) => g.id === openId) ?? null;

  const usage = useMemo(() => {
    const m = new Map<string, number>();
    for (const item of items)
      for (const g of item.ingredients) m.set(g.id, (m.get(g.id) ?? 0) + 1);
    return m;
  }, [items]);

  const shown = useMemo(
    () => filterByText(ingredients, deferredQuery, (g) => g.name),
    [ingredients, deferredQuery],
  );

  const groups = useMemo(
    () => (openId ? dishesUsingIngredient(items, categories, openId) : []),
    [openId, items, categories],
  );

  // only rebuilt when the rows in view change, not on every keystroke
  const rows = useMemo(
    () =>
      shown.map((g) => (
        <li key={g.id}>
          <button
            type="button"
            onClick={() => setOpenId(g.id)}
            aria-label={t("settingsAdmin.openIngredient", { name: g.name })}
            className="flex min-h-11 w-full items-center gap-3 px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="min-w-0 flex-1 break-words font-medium">{g.name}</span>
            <span className="w-24 shrink-0 text-right tabular-nums text-muted-foreground">
              {g.price > 0 ? `+${formatMoney(g.price)}` : "—"}
            </span>
            <span className="w-10 shrink-0 text-right tabular-nums text-muted-foreground">
              {usage.get(g.id) ?? 0}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </li>
      )),
    [shown, usage, t],
  );

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const name = newIngredient.trim();
    if (!name) return;
    const price = newPrice.trim() === "" ? 0 : Number(newPrice);
    if (!Number.isFinite(price) || price < 0) {
      toast.error(t("menu.validIngredientPrice"));
      return;
    }
    const ok = await run(
      () => createIngredient(name, price),
      t("menu.ingredientAdded", { name }),
    );
    if (!ok) return;
    setNewIngredient("");
    setNewPrice("");
  }

  const usedBy = deleting ? (usage.get(deleting.id) ?? 0) : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("menu.ingredientsTitle")}</CardTitle>
        <CardDescription>{t("settingsAdmin.ingredientsIntro")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
          <Input
            value={newIngredient}
            onChange={(e) => setNewIngredient(e.target.value)}
            placeholder={t("menu.newIngredientPlaceholder")}
            className="h-11 w-full min-w-0 sm:w-auto sm:flex-1"
            aria-label={t("menu.newIngredientAria")}
          />
          <Input
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            type="number"
            step="0.01"
            min="0"
            inputMode="decimal"
            placeholder="0.00"
            className="h-11 w-28"
            aria-label={t("menu.ingredientPrice")}
          />
          <Button
            type="submit"
            className="ml-auto h-11 sm:ml-0"
            disabled={busy || !newIngredient.trim()}
          >
            <Plus className="mr-1 h-4 w-4" /> {t("common.add")}
          </Button>
        </form>

        <ListSearch
          value={query}
          onChange={setQuery}
          placeholder={t("settingsAdmin.searchIngredient")}
          shown={shown.length}
          total={ingredients.length}
        />

        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {ingredients.length === 0
              ? t("menu.noIngredientsYet")
              : t("settingsAdmin.noIngredientMatch")}
          </p>
        ) : (
          <div>
            <div
              aria-hidden
              className="sticky top-0 z-10 flex gap-3 border-b bg-card px-2 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              <span className="flex-1">{t("settingsAdmin.colIngredient")}</span>
              <span className="w-24 text-right">{t("settingsAdmin.colSurcharge")}</span>
              <span className="w-10 text-right">{t("settingsAdmin.colDishes")}</span>
              <span className="w-4" />
            </div>
            <ul className="divide-y">{rows}</ul>
          </div>
        )}
      </CardContent>

      <IngredientPanel
        ingredient={open}
        dishCount={open ? (usage.get(open.id) ?? 0) : 0}
        groups={groups}
        busy={busy}
        onClose={() => setOpenId(null)}
        onSave={(g, fields) =>
          run(
            () => updateIngredient(g.id, fields),
            t("menu.ingredientSaved", { name: fields.name }),
          )
        }
        onDelete={setDeleting}
      />
      <ConfirmDeleteDialog
        open={deleting !== null}
        title={t("menu.confirmDeleteTitle", { name: deleting?.name ?? "" })}
        confirmLabel={t("menu.deleteIngredientAria", { name: deleting?.name ?? "" })}
        busy={busy}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const g = deleting;
          await run(() => deleteIngredient(g.id), t("menu.nameDeleted", { name: g.name }));
        }}
      >
        {deleting && (
          <p className="text-sm">
            {usedBy === 1
              ? t("menu.confirmDeleteIngredientUsageOne")
              : t("menu.confirmDeleteIngredientUsage", { count: usedBy })}
          </p>
        )}
      </ConfirmDeleteDialog>
    </Card>
  );
}
