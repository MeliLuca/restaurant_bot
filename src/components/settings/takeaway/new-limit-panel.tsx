"use client";

import { useState } from "react";
import { ListSearch } from "@/components/settings/shared/list-search";
import { EditPanel } from "@/components/settings/shared/edit-panel";
import { LimitFields } from "@/components/settings/takeaway/limit-fields";
import type { Category } from "@/lib/database.types";
import { filterByText, toggleOne } from "@/lib/settings/list";
import { parsePieces } from "@/lib/settings/takeaway-limits";
import { useT } from "@/lib/i18n/use-translation";

export function NewLimitPanel({
  categories,
  limited,
  slotMinutes,
  busy,
  onClose,
  onSave,
}: {
  categories: Category[];
  /** Categories that already have a limit: saving again would replace it */
  limited: ReadonlySet<string>;
  slotMinutes: number;
  busy: boolean;
  onClose: () => void;
  onSave: (categoryIds: string[], pieces: number, window: number) => void;
}) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [ticked, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [pieces, setPieces] = useState("");
  const [window, setWindow] = useState(slotMinutes);

  const shown = filterByText(categories, query, (c) => c.name);
  const max = parsePieces(pieces);
  // limited meanwhile on another device: no longer to add
  const chosen = new Set(Array.from(ticked).filter((id) => !limited.has(id)));

  return (
    <EditPanel
      title={t("settingsLists.newLimit")}
      dirty={chosen.size > 0 || pieces !== "" || window !== slotMinutes}
      busy={busy}
      problem={
        chosen.size === 0
          ? t("settingsLists.pickCategory")
          : max === null
            ? t("settingsLists.typePieces")
            : null
      }
      onClose={onClose}
      onSave={() => {
        if (max !== null) onSave(Array.from(chosen), max, window);
      }}
    >
      <LimitFields
        pieces={pieces}
        window={window}
        savedWindow={slotMinutes}
        slotMinutes={slotMinutes}
        onPieces={setPieces}
        onWindow={setWindow}
      />
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">{t("settingsLists.eachNotSum")}</p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">
          {t("settingsLists.categories")}{" "}
          <span className="font-normal text-muted-foreground" aria-live="polite">
            {t("settingsLists.chosen", { count: chosen.size })}
          </span>
        </legend>
        <ListSearch
          value={query}
          onChange={setQuery}
          placeholder={t("settingsLists.searchCategories")}
          shown={shown.length}
          total={categories.length}
        />
        {shown.length === 0 && (
          <p className="text-sm text-muted-foreground">
            {categories.length === 0 ? t("settings.noCategoriesYet") : t("settingsLists.noResults")}
          </p>
        )}
        {shown.map((c) => {
          const taken = limited.has(c.id);
          return (
            <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-primary"
                disabled={taken}
                checked={chosen.has(c.id)}
                onChange={() => setChosen((s) => toggleOne(s, c.id))}
              />
              <span className="min-w-0 flex-1 break-words">{c.name}</span>
              {taken && (
                <span className="text-xs text-muted-foreground">{t("settingsLists.hasLimit")}</span>
              )}
            </label>
          );
        })}
      </fieldset>
    </EditPanel>
  );
}
