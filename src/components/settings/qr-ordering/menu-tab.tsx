"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, EyeOff, Search, TriangleAlert } from "lucide-react";
import { useUnsavedGuard } from "@/components/settings/shared/use-unsaved-guard";
import { errorText } from "@/lib/settings/error-text";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ModuleSwitch } from "@/components/settings/smart-floor-module";
import { fetchCategories } from "@/lib/api";
import {
  ONLINE_ITEMS_PAGE,
  fetchHiddenCounts,
  fetchOnlineItemsPage,
  setCategoryVisibleOnline,
  setItemDescription,
  setItemVisibleOnline,
  type OnlineItemsPage,
  type OnlineMenuItem,
} from "@/lib/qr-ordering/staff-api";
import type { Category } from "@/lib/database.types";
import { formatMoney } from "@/lib/constants";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

const SEARCH_DEBOUNCE_MS = 250;

/**
 * Menù online: which categories and dishes guests see, and each dish's
 * description. Search-first and paged on the server — the menu has thousands
 * of items, so nothing here loads them all.
 */
export function QrMenuTab() {
  const t = useT();
  const [categories, setCategories] = useState<Category[] | null>(null);
  const [hidden, setHidden] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [result, setResult] = useState<OnlineItemsPage | null>(null);
  const [loadingItems, setLoadingItems] = useState(false);

  // typed and not saved yet, by dish: kept while moving between pages,
  // categories and searches
  const [drafts, setDrafts] = useState<ReadonlyMap<string, { text: string; saved: string }>>(
    new Map(),
  );
  const unsaved = Array.from(drafts.values()).filter((d) => d.text.trim() !== d.saved).length;
  const { dialog } = useUnsavedGuard(unsaved > 0);

  function setDraft(item: OnlineMenuItem, text: string) {
    setDrafts((cur) => {
      const saved = item.description ?? "";
      const next = new Map(cur);
      if (text === saved) next.delete(item.id);
      else next.set(item.id, { text, saved });
      return next;
    });
  }

  const loadCategories = useCallback(async () => {
    try {
      const [cats, counts] = await Promise.all([fetchCategories(), fetchHiddenCounts()]);
      setCategories(cats);
      setHidden(counts);
      setError(null);
    } catch (e) {
      setError(errorText(e, t));
    }
  }, [t]);
  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  // typing settles before the query goes out; a new query starts at page 1
  useEffect(() => {
    const id = setTimeout(() => {
      setQuery(search);
      setPage(0);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    let alive = true;
    setLoadingItems(true);
    fetchOnlineItemsPage({ categoryId, search: query, page })
      .then((r) => alive && setResult(r))
      .catch((e) => alive && toast.error(errorText(e, t)))
      .finally(() => alive && setLoadingItems(false));
    return () => {
      alive = false;
    };
  }, [categoryId, query, page, t]);

  function chooseCategory(id: string | null) {
    setCategoryId(id);
    setPage(0);
  }

  async function toggleCategory(cat: Category, visible: boolean) {
    setCategories((cur) => cur?.map((c) => (c.id === cat.id ? { ...c, visible_online: visible } : c)) ?? cur);
    try {
      await setCategoryVisibleOnline(cat.id, visible);
    } catch (e) {
      setCategories((cur) => cur?.map((c) => (c.id === cat.id ? cat : c)) ?? cur);
      toast.error(errorText(e, t, t("qr.settings.saveFailed")));
    }
  }

  function patchItem(id: string, patch: Partial<OnlineMenuItem>) {
    setResult((cur) =>
      cur && { ...cur, items: cur.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) },
    );
  }

  async function toggleItem(item: OnlineMenuItem, visible: boolean) {
    patchItem(item.id, { visible_online: visible });
    setHidden((cur) => {
      const next = new Map(cur);
      next.set(item.category_id, Math.max(0, (next.get(item.category_id) ?? 0) + (visible ? -1 : 1)));
      return next;
    });
    try {
      await setItemVisibleOnline(item.id, visible);
    } catch (e) {
      patchItem(item.id, { visible_online: item.visible_online });
      void loadCategories();
      toast.error(errorText(e, t, t("qr.settings.saveFailed")));
    }
  }

  if (error) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 py-5 text-sm">
          <TriangleAlert className="h-5 w-5 text-destructive" />
          <span className="flex-1">{error}</span>
          <Button variant="outline" className="h-11" onClick={() => void loadCategories()}>
            {t("common.retry")}
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (!categories) return <div className="h-64 animate-pulse rounded-xl bg-muted" />;

  const catById = new Map(categories.map((c) => [c.id, c]));
  const selected = categoryId ? catById.get(categoryId) ?? null : null;
  const total = result?.total ?? 0;
  const from = total === 0 ? 0 : page * ONLINE_ITEMS_PAGE + 1;
  const to = Math.min(total, (page + 1) * ONLINE_ITEMS_PAGE);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{t("qr.menu.intro")}</p>

      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        {/* Categories: pick one to filter, switch to hide it all online */}
        <nav
          aria-label={t("qr.menu.categories")}
          className="flex max-h-72 shrink-0 flex-col gap-1 overflow-y-auto rounded-xl border p-2 md:max-h-[70vh] md:w-64"
        >
          <button
            type="button"
            onClick={() => chooseCategory(null)}
            className={cn(
              "flex min-h-11 items-center rounded-lg px-3 text-left text-sm font-medium",
              categoryId === null ? "bg-primary text-primary-foreground" : "hover:bg-accent",
            )}
          >
            {t("qr.menu.allCategories")}
          </button>
          {categories.map((c) => {
            const n = hidden.get(c.id) ?? 0;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => chooseCategory(c.id)}
                className={cn(
                  "flex min-h-11 items-center gap-2 rounded-lg px-3 text-left text-sm",
                  categoryId === c.id ? "bg-primary text-primary-foreground" : "hover:bg-accent",
                  !c.visible_online && categoryId !== c.id && "text-muted-foreground",
                )}
              >
                {!c.visible_online && <EyeOff className="h-3.5 w-3.5 shrink-0" />}
                <span className={cn("min-w-0 flex-1 truncate", !c.visible_online && "line-through")}>
                  {c.name}
                </span>
                {n > 0 && c.visible_online && (
                  <span className="shrink-0 text-xs opacity-80">
                    {t("qr.menu.hiddenCount", { count: n })}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {selected && (
            <Card>
              <CardContent className="flex flex-col gap-1 py-3">
                <div className="flex items-center gap-3">
                  <p className="min-w-0 flex-1 font-semibold">{selected.name}</p>
                  <span className="text-sm text-muted-foreground">{t("qr.menu.categoryVisible")}</span>
                  <ModuleSwitch
                    checked={selected.visible_online}
                    disabled={false}
                    label={t("qr.menu.categoryVisible")}
                    onLabel={t("qr.settings.on")}
                    offLabel={t("qr.settings.off")}
                    onChange={(on) => void toggleCategory(selected, on)}
                  />
                </div>
                {!selected.visible_online && (
                  <p className="text-sm text-muted-foreground">{t("qr.menu.categoryHiddenNote")}</p>
                )}
              </CardContent>
            </Card>
          )}

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("qr.menu.search")}
              aria-label={t("qr.menu.search")}
              className="h-11 pl-9"
            />
          </div>

          {unsaved > 0 && (
            <p role="status" className="text-sm text-muted-foreground">
              {t("settingsUi.unsavedDescriptions", { count: unsaved })}
            </p>
          )}

          <div className={cn("flex flex-col gap-2", loadingItems && "opacity-60")}>
            {result && result.items.length === 0 && !loadingItems && (
              <p className="py-8 text-center text-sm text-muted-foreground">{t("qr.menu.noItems")}</p>
            )}
            {result?.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                categoryName={categoryId ? null : catById.get(item.category_id)?.name ?? null}
                categoryHidden={catById.get(item.category_id)?.visible_online === false}
                onToggle={(v) => void toggleItem(item, v)}
                draft={drafts.get(item.id)?.text ?? null}
                onDraft={(text) => setDraft(item, text)}
                onDescription={(d) => {
                  patchItem(item.id, { description: d });
                  setDraft({ ...item, description: d }, d ?? "");
                }}
              />
            ))}
          </div>

          {total > ONLINE_ITEMS_PAGE && (
            <div className="flex items-center justify-between gap-2">
              <Button
                variant="outline"
                className="h-11"
                disabled={page === 0 || loadingItems}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="mr-1 h-4 w-4" /> {t("qr.menu.prev")}
              </Button>
              <span className="text-sm tabular-nums text-muted-foreground">
                {t("qr.menu.page", { from, to, total })}
              </span>
              <Button
                variant="outline"
                className="h-11"
                disabled={to >= total || loadingItems}
                onClick={() => setPage((p) => p + 1)}
              >
                {t("qr.menu.next")} <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          )}
        </div>
      </div>
      {dialog}
    </div>
  );
}

function ItemRow({
  item,
  categoryName,
  categoryHidden,
  draft: typed,
  onToggle,
  onDraft,
  onDescription,
}: {
  item: OnlineMenuItem;
  categoryName: string | null;
  categoryHidden: boolean;
  /** null: nothing typed that is not saved */
  draft: string | null;
  onToggle: (visible: boolean) => void;
  onDraft: (text: string) => void;
  onDescription: (d: string | null) => void;
}) {
  const t = useT();
  const [saving, setSaving] = useState(false);
  const draft = typed ?? item.description ?? "";
  const dirty = draft.trim() !== (item.description ?? "");

  async function saveDescription() {
    setSaving(true);
    try {
      onDescription(await setItemDescription(item.id, draft));
      toast.success(t("qr.menu.descriptionSaved"));
    } catch (e) {
      toast.error(errorText(e, t, t("qr.settings.saveFailed")));
    } finally {
      setSaving(false);
    }
  }

  const shownOnline = item.visible_online && !categoryHidden && !item.is_coperto;

  return (
    <Card className={cn(!shownOnline && "bg-muted/40")}>
      <CardContent className="flex flex-col gap-2 p-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className={cn("font-medium", !shownOnline && "text-muted-foreground")}>
              {item.codice && (
                <span className="mr-1.5 tabular-nums text-muted-foreground">{item.codice}</span>
              )}
              {item.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatMoney(item.price)}
              {categoryName && ` · ${categoryName}`}
              {!item.is_available && ` · ${t("qr.menu.unavailable")}`}
            </p>
          </div>
          {item.is_coperto ? (
            <span className="max-w-40 text-right text-xs text-muted-foreground">
              {t("qr.menu.coperto")}
            </span>
          ) : (
            <ModuleSwitch
              checked={item.visible_online}
              disabled={false}
              label={`${t("qr.menu.visible")}: ${item.name}`}
              onLabel={t("qr.settings.on")}
              offLabel={t("qr.settings.off")}
              onChange={onToggle}
            />
          )}
        </div>
        {!item.is_coperto && (
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-start"
            onSubmit={(e) => {
              e.preventDefault();
              if (dirty) void saveDescription();
            }}
          >
            <textarea
              value={draft}
              onChange={(e) => onDraft(e.target.value)}
              readOnly={saving}
              rows={2}
              maxLength={500}
              placeholder={t("qr.menu.descriptionPlaceholder")}
              aria-label={`${t("qr.menu.description")}: ${item.name}`}
              className="min-h-11 flex-1 resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            {dirty && (
              <Button type="submit" className="h-11" disabled={saving}>
                {t("qr.menu.saveDescription")}
              </Button>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  );
}
