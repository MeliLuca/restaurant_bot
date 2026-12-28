"use client";

import { useState } from "react";
import { Ban, Check } from "lucide-react";
import { OutList, type OutRow } from "@/components/settings/availability/out-list";
import { ListSearch } from "@/components/settings/shared/list-search";
import { SelectionBar } from "@/components/settings/shared/selection-bar";
import { CheckBox } from "@/components/settings/shared/check-box";
import { useRun } from "@/components/settings/shared/use-run";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import {
  setIngredientAvailability,
  setIngredientsAvailability,
  updateMenuItem,
  type MenuItemWithIngredients,
} from "@/lib/settings-api";
import type { Ingredient } from "@/lib/database.types";
import { dishCounts, unavailableDishes } from "@/lib/settings/availability-list";
import { filterByText, toggleAllShown, toggleOne } from "@/lib/settings/list";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/** Rows of "Esauriti ora" kept on the page: one common ingredient can block
 *  hundreds of dishes, and the ingredients below must stay in reach */
const OUT_SHOWN = 5;

interface AvailabilityBoardProps {
  ingredients: Ingredient[];
  items: MenuItemWithIngredients[];
  onChanged: () => Promise<void>;
}

export function AvailabilityBoard({ ingredients, items, onChanged }: AvailabilityBoardProps) {
  const t = useT();
  const { busy, run } = useRun(onChanged);
  const [query, setQuery] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [allOut, setAllOut] = useState(false);

  const counts = dishCounts(items);
  const usedIn = (id: string) => {
    const n = counts.get(id) ?? 0;
    return n === 1 ? t("settingsLists.dishesOne") : t("settingsLists.dishes", { count: n });
  };

  function toggle(g: Ingredient) {
    const n = counts.get(g.id) ?? 0;
    void run(
      () => setIngredientAvailability(g.id, !g.is_available),
      g.is_available
        ? t(n === 1 ? "avail.outOfStockOne" : "avail.outOfStockMany", { name: g.name, count: n })
        : t("avail.backInStock", { name: g.name }),
    );
  }

  const outIngredients = ingredients.filter((g) => !g.is_available);
  const { manual, blocked } = unavailableDishes(items);
  // what can be restored comes first
  const out: OutRow[] = [
    ...outIngredients.map((g) => {
      const n = counts.get(g.id) ?? 0;
      return {
        key: g.id,
        name: g.name,
        reason: n === 1 ? t("settingsLists.hidesOne") : t("settingsLists.hides", { count: n }),
        restore: () => toggle(g),
      };
    }),
    ...manual.map((item) => ({
      key: item.id,
      name: item.name,
      reason: t("avail.takenOffManually"),
      restore: () =>
        void run(
          () => updateMenuItem(item.id, { is_available: true }),
          t("avail.backOnMenu", { name: item.name }),
        ),
    })),
    ...blocked.map(({ dish, missing }) => ({
      key: dish.id,
      name: dish.name,
      reason: t("avail.outOf", { names: missing.join(", ") }),
    })),
  ];

  const shown = filterByText(ingredients, query, (g) => g.name);
  const shownIds = shown.map((g) => g.id);
  const selected = new Set(ingredients.filter((g) => picked.has(g.id)).map((g) => g.id));
  const allShown = shownIds.length > 0 && shownIds.every((id) => selected.has(id));

  function setSelected(available: boolean) {
    const ids = Array.from(selected);
    void run(
      () => setIngredientsAvailability(ids, available),
      t(available ? "settingsLists.markedAvailable" : "settingsLists.markedOut", {
        count: ids.length,
      }),
    ).then((ok) => ok && setPicked(new Set()));
  }

  const state = (g: Ingredient) => (
    <span
      className={cn(
        "flex w-28 shrink-0 items-center gap-1.5 text-sm font-medium",
        g.is_available ? "text-emerald-700" : "text-red-700",
      )}
    >
      {g.is_available ? (
        <Check className="h-4 w-4" aria-hidden />
      ) : (
        <Ban className="h-4 w-4" aria-hidden />
      )}
      {g.is_available ? t("settingsLists.available") : t("settingsLists.out")}
    </span>
  );
  const cells = (g: Ingredient) => (
    <>
      <span className="min-w-0 flex-1 break-words font-medium">{g.name}</span>
      <span className="w-20 shrink-0 text-xs tabular-nums text-muted-foreground">
        {usedIn(g.id)}
      </span>
      {state(g)}
    </>
  );

  return (
    <>
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t("settingsLists.outNow")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("settingsLists.outNowHelp")}{" "}
            {out.length > 0 &&
              t("settingsLists.outNowCount", {
                ingredients: outIngredients.length,
                items: manual.length + blocked.length,
              })}
          </p>
        </div>
        {out.length === 0 ? (
          <p className="rounded-xl border px-4 py-6 text-center text-sm text-muted-foreground">
            {t("settingsLists.nothingOut")}
          </p>
        ) : (
          <div className="rounded-xl border">
            <OutList rows={out.slice(0, OUT_SHOWN)} busy={busy} />
            {out.length > OUT_SHOWN && (
              <Button
                type="button"
                variant="ghost"
                className="h-11 w-full rounded-t-none border-t"
                onClick={() => setAllOut(true)}
              >
                {t("settingsLists.showAll", { count: out.length })}
              </Button>
            )}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-48 flex-1">
            <h2 className="text-lg font-semibold">{t("settingsLists.ingredientsTitle")}</h2>
            <p className="text-sm text-muted-foreground">
              {selecting ? t("settingsLists.selectingHelp") : t("settingsLists.ingredientsHelp")}
            </p>
          </div>
          {ingredients.length > 0 && (
            <Button
              type="button"
              variant={selecting ? "default" : "outline"}
              className="h-11"
              aria-pressed={selecting}
              onClick={() => {
                setSelecting(!selecting);
                setPicked(new Set());
              }}
            >
              {selecting ? t("settingsLists.selectDone") : t("settingsLists.selectMany")}
            </Button>
          )}
        </div>

        <ListSearch
          value={query}
          onChange={setQuery}
          placeholder={t("settingsLists.searchIngredients")}
          shown={shown.length}
          total={ingredients.length}
        />

        {shown.length === 0 ? (
          <p className="rounded-xl border px-4 py-8 text-center text-sm text-muted-foreground">
            {ingredients.length === 0
              ? t("avail.noIngredientsDefined")
              : t("settingsLists.noResults")}
          </p>
        ) : (
          <div className="rounded-xl border">
            <div
              className={cn(
                "flex min-h-11 items-center gap-2 border-b pr-3 text-xs font-medium text-muted-foreground",
                selecting ? "pl-1" : "pl-3",
              )}
            >
              {selecting && (
                <CheckBox
                  label={t("settingsLists.selectAll")}
                  checked={allShown}
                  mixed={shownIds.some((id) => selected.has(id))}
                  onChange={() => setPicked(toggleAllShown(selected, shownIds))}
                />
              )}
              <span className="min-w-0 flex-1">{t("settingsLists.colIngredient")}</span>
              <span className="w-20 shrink-0">{t("settingsLists.colUsed")}</span>
              <span className="w-28 shrink-0">{t("settingsLists.colState")}</span>
            </div>
            <ul className="divide-y">
              {shown.map((g) => (
                <li key={g.id}>
                  {selecting ? (
                    // the whole row ticks the box: stock is not touched here
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 pl-1 pr-3 text-sm hover:bg-accent">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center">
                        <input
                          type="checkbox"
                          className="h-5 w-5 accent-primary"
                          checked={selected.has(g.id)}
                          onChange={() => setPicked(toggleOne(selected, g.id))}
                        />
                      </span>
                      {cells(g)}
                    </label>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      aria-pressed={!g.is_available}
                      onClick={() => toggle(g)}
                      className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-accent disabled:opacity-60"
                    >
                      {cells(g)}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        <SelectionBar
          hidden={selected.size - shownIds.filter((id) => selected.has(id)).length}
          count={selected.size}
          onClear={() => setPicked(new Set())}
        >
          <Button
            type="button"
            variant="destructive"
            className="h-11"
            disabled={busy}
            onClick={() => setSelected(false)}
          >
            {t("settingsLists.markOut")}
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11"
            disabled={busy}
            onClick={() => setSelected(true)}
          >
            {t("settingsLists.markAvailable")}
          </Button>
        </SelectionBar>
      </section>

      <Sheet open={allOut} onOpenChange={setAllOut}>
        <SheetContent side="right">
          <div className="flex h-full flex-col">
            <SheetTitle className="px-4 pb-3 text-lg font-semibold">
              {t("settingsLists.outNow")}
            </SheetTitle>
            <div className="min-h-0 flex-1 overflow-y-auto pb-4">
              <OutList rows={out} busy={busy} />
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
