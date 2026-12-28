"use client";

import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/settings/shared/confirm-delete-dialog";
import { ListSearch } from "@/components/settings/shared/list-search";
import { SaveBar } from "@/components/settings/shared/save-bar";
import { useUnsavedGuard } from "@/components/settings/shared/use-unsaved-guard";
import { useRun } from "@/components/settings/tables/use-run";
import { ActiveSwitch } from "@/components/settings/takeaway/active-switch";
import { LimitPanel } from "@/components/settings/takeaway/limit-panel";
import { NewLimitPanel } from "@/components/settings/takeaway/new-limit-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  deleteCategoryLimit,
  saveCategoryLimit,
  updateSlotConfig,
} from "@/lib/takeaway/api";
import { formatDuration, parseHHmm, type SlotConfig } from "@/lib/takeaway/slots";
import type { Category, TakeawayCategoryLimit } from "@/lib/database.types";
import { rebaseDraft } from "@/lib/settings/draft";
import { filterByText } from "@/lib/settings/list";
import { activeCount } from "@/lib/settings/takeaway-limits";
import { useT } from "@/lib/i18n/use-translation";

/** Slot widths worth offering: anything finer is noise on a phone-order pad */
const SLOT_CHOICES = [15, 20, 30, 60];
/** Past this many limits the list gets its search box */
const SEARCH_FROM = 8;

export function SlotsForm({
  config,
  onChanged,
}: {
  config: SlotConfig;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const { busy, run } = useRun(onChanged);
  const [draft, setDraft] = useState<SlotConfig>(config);
  const stored = useRef(config);

  // a re-read with the same values must not wipe what is being typed
  useEffect(() => {
    const before = stored.current;
    stored.current = config;
    setDraft((d) => rebaseDraft({ ...d }, { ...before }, { ...config }));
  }, [config]);

  const windowInvalid =
    parseHHmm(draft.serviceStart) === null || parseHHmm(draft.serviceEnd) === null;
  const dirty =
    draft.slotMinutes !== config.slotMinutes ||
    draft.serviceStart !== config.serviceStart ||
    draft.serviceEnd !== config.serviceEnd;
  const { dialog } = useUnsavedGuard(dirty);

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">{t("settings.takeawaySlotsTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("settings.takeawaySlotsBody")}</p>
      </div>
      <div className="flex flex-col gap-3 rounded-xl border p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {t("settings.slotLength")}
              <Select
                value={String(draft.slotMinutes)}
                onValueChange={(v) =>
                  setDraft({ ...draft, slotMinutes: Number(v) })
                }
              >
                <SelectTrigger className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SLOT_CHOICES.map((m) => (
                    <SelectItem key={m} value={String(m)} className="min-h-11">
                      {formatDuration(m)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {t("settings.serviceStart")}
              <Input
                type="time"
                value={draft.serviceStart}
                onChange={(e) =>
                  setDraft({ ...draft, serviceStart: e.target.value })
                }
                className="h-11"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {t("settings.serviceEnd")}
              <Input
                type="time"
                value={draft.serviceEnd}
                onChange={(e) =>
                  setDraft({ ...draft, serviceEnd: e.target.value })
                }
                className="h-11"
              />
            </label>
          </div>
        {!windowInvalid && (
          <p className="text-sm text-muted-foreground">
            {t("settings.slotPreview", {
              start: draft.serviceStart,
              end: draft.serviceEnd,
              length: formatDuration(draft.slotMinutes),
            })}
          </p>
        )}
      </div>
      <SaveBar
        dirty={dirty}
        busy={busy}
        problem={windowInvalid ? t("settings.serviceWindowInvalid") : null}
        onDiscard={() => setDraft(config)}
        onSave={() => void run(() => updateSlotConfig(draft), t("settings.takeawaySlotsSaved"))}
      />
      {dialog}
    </section>
  );
}

export function LimitsList({
  categories,
  limits,
  slotMinutes,
  onChanged,
}: {
  categories: Category[];
  limits: TakeawayCategoryLimit[];
  slotMinutes: number;
  onChanged: () => Promise<void>;
}) {
  const t = useT();
  const { busy, run } = useRun(onChanged);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);

  const byCategory = new Map(limits.map((l) => [l.category_id, l]));
  // in the menu's order
  const rows = categories.flatMap((category) => {
    const limit = byCategory.get(category.id);
    return limit ? [{ category, limit }] : [];
  });
  const searchable = rows.length > SEARCH_FROM;
  const shown = searchable ? filterByText(rows, query, (r) => r.category.name) : rows;
  const active = activeCount(rows.map((r) => r.limit));
  const current = rows.find((r) => r.category.id === editing) ?? null;

  async function add(ids: string[], pieces: number, window: number) {
    const ok = await run(
      async () => {
        for (const category_id of ids)
          await saveCategoryLimit({
            category_id,
            max_items: pieces,
            window_minutes: window,
            is_active: true,
          });
      },
      t("settingsLists.limitsAdded", { count: ids.length }),
    );
    if (ok) setAdding(false);
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-48 flex-1">
          <h2 className="text-lg font-semibold">{t("settings.takeawayLimitsTitle")}</h2>
          <p className="text-sm text-muted-foreground">
            {t(active === 1 ? "settingsLists.limitsStatusOne" : "settingsLists.limitsStatus", {
              active,
              total: categories.length,
            })}
          </p>
        </div>
        <Button className="h-11" onClick={() => setAdding(true)}>
          <Plus className="mr-1 h-4 w-4" /> {t("settingsLists.addLimit")}
        </Button>
      </div>

      {searchable && (
        <ListSearch
          value={query}
          onChange={setQuery}
          placeholder={t("settingsLists.searchLimits")}
          shown={shown.length}
          total={rows.length}
        />
      )}

      {shown.length === 0 ? (
        <p className="rounded-xl border px-4 py-8 text-center text-sm text-muted-foreground">
          {rows.length === 0 ? t("settingsLists.noLimits") : t("settingsLists.noResults")}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {shown.map(({ category, limit }) => (
            <li key={category.id} className="flex items-center gap-2 pr-3">
              <button
                type="button"
                onClick={() => setEditing(category.id)}
                aria-label={t("settingsLists.editRow", { name: category.name })}
                className="flex min-h-14 min-w-0 flex-1 flex-col justify-center px-4 py-1 text-left hover:bg-accent"
              >
                <span className="max-w-full break-words text-sm font-medium">{category.name}</span>
                <span className="text-sm text-muted-foreground">
                  {t("settingsLists.limitLine", {
                    count: limit.max_items,
                    window: formatDuration(limit.window_minutes),
                  })}
                </span>
              </button>
              <ActiveSwitch
                checked={limit.is_active}
                disabled={busy}
                label={t("settingsLists.limitSwitch", { name: category.name })}
                text={
                  limit.is_active
                    ? t("settingsLists.limitActive")
                    : t("settingsLists.limitPaused")
                }
                onChange={() =>
                  void run(
                    () =>
                      saveCategoryLimit({
                        category_id: category.id,
                        max_items: limit.max_items,
                        window_minutes: limit.window_minutes,
                        is_active: !limit.is_active,
                      }),
                    t("settings.limitSaved", { name: category.name }),
                  )
                }
              />
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <NewLimitPanel
          categories={categories}
          limited={new Set(byCategory.keys())}
          slotMinutes={slotMinutes}
          busy={busy}
          onClose={() => setAdding(false)}
          onSave={(ids, pieces, window) => void add(ids, pieces, window)}
        />
      )}
      {current && (
        <LimitPanel
          key={current.category.id}
          name={current.category.name}
          limit={current.limit}
          slotMinutes={slotMinutes}
          busy={busy}
          onClose={() => setEditing(null)}
          onSave={(max_items, window_minutes) =>
            void run(
              () =>
                saveCategoryLimit({
                  category_id: current.category.id,
                  max_items,
                  window_minutes,
                  is_active: current.limit.is_active,
                }),
              t("settings.limitSaved", { name: current.category.name }),
            ).then((ok) => ok && setEditing(null))
          }
          onRemove={() =>
            setRemoving({ id: current.category.id, name: current.category.name })
          }
        />
      )}
      <ConfirmDeleteDialog
        open={removing !== null}
        title={t("settingsLists.removeLimitTitle", { name: removing?.name ?? "" })}
        confirmLabel={t("settingsLists.removeLimit")}
        busy={busy}
        onClose={() => setRemoving(null)}
        onConfirm={async () => {
          if (!removing) return;
          const { id, name } = removing;
          if (await run(() => deleteCategoryLimit(id), t("settings.limitCleared", { name })))
            setEditing(null);
        }}
      >
        <p className="text-sm">{t("settingsLists.removeLimitEffect")}</p>
      </ConfirmDeleteDialog>
    </section>
  );
}
