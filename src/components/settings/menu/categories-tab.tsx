"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Plus, Printer as PrinterIcon, Trash2 } from "lucide-react";
import { CheckBox } from "@/components/settings/shared/check-box";
import { ConfirmDeleteDialog } from "@/components/settings/shared/confirm-delete-dialog";
import { ListSearch } from "@/components/settings/shared/list-search";
import { SelectionBar } from "@/components/settings/shared/selection-bar";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Category, Printer } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { filterByText, toggleAllShown, toggleOne } from "@/lib/settings/list";
import { createCategory, deleteCategory, setCategoryPrinter } from "@/lib/settings-api";

// Radix Select can't carry an empty-string value; sentinel for "no printer"
const NO_PRINTER = "none";

export function CategoriesTab({
  categories,
  printers,
  stats,
  busy,
  run,
  onChanged,
}: {
  categories: Category[];
  printers: Printer[];
  stats: Map<string, { total: number; off: number }>;
  busy: boolean;
  run: (action: () => Promise<void>, success: string) => Promise<boolean>;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const [newCategory, setNewCategory] = useState("");
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const locked = busy || bulkBusy;

  const shown = filterByText(categories, query, (c) => c.name);
  const shownIds = shown.map((c) => c.id);
  // from the live list, so a deleted category never stays counted
  const picked = categories.filter((c) => selected.has(c.id));
  const allShownPicked = shown.length > 0 && shown.every((c) => selected.has(c.id));

  const printerName = (id: string | null) =>
    printers.find((p) => p.id === id)?.name ?? t("menu.noPrinterShort");

  function handleDelete(c: Category) {
    // the database refuses it anyway: say so before asking
    const count = stats.get(c.id)?.total ?? 0;
    if (count > 0) {
      toast.error(
        t(count === 1 ? "settingsUi.categoryHasItemsOne" : "settingsUi.categoryHasItems", {
          name: c.name,
          count,
        }),
      );
      return;
    }
    setDeleting(c);
  }

  /** The selection survives a failure, to try again without picking it anew */
  async function changePrinter(printerId: string | null) {
    setBulkBusy(true);
    const total = picked.length;
    const results = await Promise.allSettled(
      picked.map((c) => setCategoryPrinter(c.id, printerId)),
    );
    await onChanged();
    setBulkBusy(false);
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed > 0) {
      toast.error(t("settingsAdmin.printersFailed", { failed, total }));
      return;
    }
    setSelected(new Set());
    toast.success(
      t(
        total === 1
          ? "settingsAdmin.printersChangedOne"
          : "settingsAdmin.printersChangedMany",
        { count: total, printer: printerName(printerId) },
      ),
    );
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const name = newCategory.trim();
    if (!name) return;
    const ok = await run(
      () => createCategory(name, categories.length + 1),
      t("menu.categoryCreated", { name }),
    );
    if (ok) setNewCategory("");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("menu.categoriesTitle")}</CardTitle>
        <CardDescription>{t("settingsAdmin.categoriesIntro")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
          <Input
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            placeholder={t("menu.newCategoryPlaceholder")}
            className="h-11 w-full min-w-0 sm:w-auto sm:flex-1"
            aria-label={t("menu.newCategoryAria")}
          />
          <Button type="submit" className="ml-auto h-11 sm:ml-0" disabled={locked || !newCategory.trim()}>
            <Plus className="mr-1 h-4 w-4" /> {t("menu.addCategory")}
          </Button>
        </form>

        <ListSearch
          value={query}
          onChange={setQuery}
          placeholder={t("settingsAdmin.searchCategory")}
          shown={shown.length}
          total={categories.length}
        />

        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {t(
              categories.length === 0
                ? "settingsAdmin.noCategories"
                : "settingsAdmin.noCategoryMatch",
            )}
          </p>
        ) : (
          <div>
            <div className="flex items-center gap-2 border-b text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <CheckBox
                checked={allShownPicked}
                mixed={shown.some((c) => selected.has(c.id))}
                label={t("settingsAdmin.selectAllCategories")}
                onChange={() => setSelected((s) => toggleAllShown(s, shownIds))}
              />
              <span className="flex-1">{t("settingsAdmin.colCategory")}</span>
              <span className="hidden w-56 sm:block">{t("settingsAdmin.colPrinter")}</span>
              <span className="w-11" aria-hidden />
            </div>
            <ul className="divide-y">
              {shown.map((c) => {
                const s = stats.get(c.id) ?? { total: 0, off: 0 };
                return (
                  <li key={c.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5">
                    <CheckBox
                      checked={selected.has(c.id)}
                      label={t("settingsAdmin.selectOne", { name: c.name })}
                      onChange={() => setSelected((prev) => toggleOne(prev, c.id))}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="break-words font-medium">{c.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {s.total === 1
                          ? t("menu.categoryItemsOne")
                          : t("menu.categoryItemsMany", { count: s.total })}
                        {s.off > 0 && ` · ${t("menu.offMenuCount", { count: s.off })}`}
                      </div>
                    </div>
                    {/* second line on a narrow screen */}
                    <div className="order-last w-full pl-[52px] sm:order-none sm:w-56 sm:pl-0">
                      <Select
                        value={c.target_printer_id ?? NO_PRINTER}
                        disabled={locked}
                        onValueChange={(v) => {
                          const printerId = v === NO_PRINTER ? null : v;
                          void run(
                            () => setCategoryPrinter(c.id, printerId),
                            t("menu.categoryPrinterSaved", {
                              name: c.name,
                              printer: printerName(printerId),
                            }),
                          );
                        }}
                      >
                        <SelectTrigger
                          className="h-11 w-full"
                          aria-label={t("menu.categoryPrinterAria", { name: c.name })}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_PRINTER} className="min-h-11">
                            {t("menu.noPrinterShort")}
                          </SelectItem>
                          {printers.map((p) => (
                            <SelectItem key={p.id} value={p.id} className="min-h-11">
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0 text-muted-foreground"
                      aria-label={t("menu.deleteCategoryAria", { name: c.name })}
                      disabled={locked}
                      onClick={() => handleDelete(c)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <SelectionBar
          hidden={picked.length - shown.filter((c) => selected.has(c.id)).length}
          count={picked.length}
          onClear={() => setSelected(new Set())}
        >
          <ActionMenu
            align="start"
            disabled={locked}
            label={t("settingsAdmin.changePrinter")}
            triggerClassName="gap-2"
            trigger={
              <>
                <PrinterIcon className="h-4 w-4" />
                {t("settingsAdmin.changePrinter")}
              </>
            }
            items={[
              ...printers.map((p) => ({
                key: p.id,
                label: p.name,
                onSelect: () => void changePrinter(p.id),
              })),
              {
                key: NO_PRINTER,
                label: t("menu.noPrinterShort"),
                onSelect: () => void changePrinter(null),
              },
            ]}
          />
        </SelectionBar>
      </CardContent>
      <ConfirmDeleteDialog
        open={deleting !== null}
        title={t("settingsUi.deleteCategoryTitle", { name: deleting?.name ?? "" })}
        confirmLabel={t("menu.deleteCategoryAria", { name: deleting?.name ?? "" })}
        busy={busy}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const { id, name } = deleting;
          await run(() => deleteCategory(id), t("menu.categoryDeleted", { name }));
        }}
      >
        <p className="text-sm">{t("settingsUi.deleteCategoryEffect")}</p>
      </ConfirmDeleteDialog>
    </Card>
  );
}
