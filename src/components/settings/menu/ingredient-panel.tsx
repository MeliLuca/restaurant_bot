"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { parseCost } from "@/components/settings/menu/parse-cost";
import { useUnsavedGuard } from "@/components/settings/shared/use-unsaved-guard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { Ingredient } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import type { IngredientDishGroup } from "@/lib/ingredient-dishes";

type Draft = { name: string; price: string; cost: string };

const toDraft = (g: Ingredient): Draft => ({
  name: g.name,
  price: g.price.toFixed(2),
  cost: g.cost == null ? "" : Number(g.cost).toFixed(2),
});

const EMPTY: Draft = { name: "", price: "", cost: "" };

/** One ingredient in the right panel: name and prices, the dishes using it,
 *  delete. The draft is asked about before the panel drops it. */
export function IngredientPanel({
  ingredient,
  dishCount,
  groups,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  ingredient: Ingredient | null;
  dishCount: number;
  groups: IngredientDishGroup[];
  busy: boolean;
  onClose: () => void;
  onSave: (
    g: Ingredient,
    fields: { name: string; price: number; cost: number | null },
  ) => Promise<boolean>;
  onDelete: (g: Ingredient) => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [forId, setForId] = useState<string | null>(null);
  // start afresh each time another ingredient is opened
  if ((ingredient?.id ?? null) !== forId) {
    setForId(ingredient?.id ?? null);
    setDraft(ingredient ? toDraft(ingredient) : EMPTY);
  }

  const stored = ingredient ? toDraft(ingredient) : EMPTY;
  const dirty =
    ingredient !== null &&
    forId === ingredient.id &&
    (draft.name !== stored.name || draft.price !== stored.price || draft.cost !== stored.cost);
  const { confirmLeave, dialog } = useUnsavedGuard(dirty);

  const price = Number(draft.price);
  const cost = parseCost(draft.cost);
  const problem = !draft.name.trim()
    ? t("menu.ingredientNameRequired")
    : !Number.isFinite(price) || price < 0
      ? t("menu.validIngredientPrice")
      : cost === undefined
        ? t("ai.analytics.validCost")
        : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ingredient || !dirty || problem || cost === undefined) return;
    if (await onSave(ingredient, { name: draft.name.trim(), price, cost })) onClose();
  }

  const set = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDraft((d) => ({ ...d, [key]: e.target.value }));

  return (
    <Sheet open={ingredient !== null} onOpenChange={(o) => !o && confirmLeave(onClose)}>
      <SheetContent side="right">
        {ingredient && (
          <form onSubmit={submit} noValidate className="flex h-full flex-col gap-3 px-5 pb-5">
            <SheetTitle className="break-words pr-6 text-lg font-semibold">
              {ingredient.name}
            </SheetTitle>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-0.5">
              <div className="grid gap-2">
                <Label htmlFor="ing-name">{t("menu.name")}</Label>
                <Input id="ing-name" value={draft.name} onChange={set("name")} className="h-11" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ing-price">{t("menu.ingredientPrice")}</Label>
                <Input
                  id="ing-price"
                  value={draft.price}
                  onChange={set("price")}
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  className="h-11"
                />
                <p className="text-xs text-muted-foreground">{t("menu.ingredientPriceHelp")}</p>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ing-cost">{t("ai.analytics.costLabel")}</Label>
                <Input
                  id="ing-cost"
                  value={draft.cost}
                  onChange={set("cost")}
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  placeholder="—"
                  className="h-11"
                />
                <p className="text-xs text-muted-foreground">
                  {t("ai.analytics.ingredientCostHelp")}
                </p>
              </div>

              <section className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold">
                  {t("menu.ingredientDishesCount", { count: dishCount })}
                </h3>
                {groups.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    {t("menu.ingredientDishesEmpty")}
                  </p>
                )}
                {groups.map((grp) => (
                  <div key={grp.category} className="flex flex-col gap-1">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {grp.category}
                    </h4>
                    <ul>
                      {grp.dishes.map((d) => (
                        <li key={d.id} className="border-b py-2 text-sm last:border-b-0">
                          <span className="font-medium">{d.title}</span>
                          {d.caption && (
                            <span className="block text-xs text-muted-foreground">{d.caption}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            </div>
            {problem && dirty && (
              <p role="alert" className="text-sm text-destructive">
                {problem}
              </p>
            )}
            <div className="flex items-center gap-2 border-t pt-3">
              <Button
                type="button"
                variant="ghost"
                className="h-11 text-destructive"
                disabled={busy}
                aria-label={t("menu.deleteIngredientAria", { name: ingredient.name })}
                onClick={() => onDelete(ingredient)}
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                {t("common.delete")}
              </Button>
              <Button type="button" variant="outline" className="ml-auto h-11" onClick={onClose}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" className="h-11" disabled={busy || !dirty || Boolean(problem)}>
                {t("common.save")}
              </Button>
            </div>
          </form>
        )}
      </SheetContent>
      {dialog}
    </Sheet>
  );
}
