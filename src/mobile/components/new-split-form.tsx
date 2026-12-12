"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/use-translation";
import { mRoutes } from "@/mobile/lib/routes";
import { nextSplitSuggestions } from "@/mobile/lib/split-names";

/**
 * Start a sottoconto: quick numbers not yet open on the table, or a free
 * name. Either goes straight to the order screen for that split; a name
 * already open simply lands on that split's order, so no duplicate.
 * Shared by the long-press sheet and the table page.
 */
export function NewSplitForm({
  tableId,
  openSplits,
  onBack,
}: {
  tableId: string;
  /** subtable of every open order on the table (null = whole table) */
  openSplits: (string | null)[];
  /** shows an "Indietro" link when given */
  onBack?: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const suggestions = nextSplitSuggestions(openSplits);
  const href = (s: string) => mRoutes.order(tableId, s.trim());

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) router.push(href(name));
      }}
    >
      <p className="text-sm text-muted-foreground">{t("m.newSplitHint")}</p>
      <div className="flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <Link
            key={s}
            href={href(s)}
            className="flex h-12 min-w-12 items-center justify-center rounded-xl border px-4 text-base font-semibold active:bg-accent"
          >
            {s}
          </Link>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("pos.newSplitPlaceholder")}
          aria-label={t("pos.newSplitNameAria")}
          maxLength={20}
          autoComplete="off"
          enterKeyHint="go"
          className="h-12 min-w-0 flex-1 rounded-xl border bg-background px-3 text-base outline-none focus:border-primary"
        />
        <button
          type="submit"
          disabled={!name.trim()}
          className="h-12 rounded-xl bg-primary px-5 text-base font-semibold text-primary-foreground disabled:opacity-50"
        >
          {t("m.go")}
        </button>
      </div>
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="min-h-12 text-sm font-medium text-muted-foreground"
        >
          {t("common.back")}
        </button>
      )}
    </form>
  );
}
