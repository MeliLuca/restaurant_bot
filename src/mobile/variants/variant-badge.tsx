"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";
import {
  ENABLED_VARIANTS,
  useUiVariant,
  useUiVariantStore,
} from "./variant-store";

/**
 * The A/B/C test switch, at the right end of every phone header (user's
 * choice, 2026-12-11). One tap opens the list; picking a letter redraws the
 * screen at once and keeps the round being taken, since every variant shares
 * the same ticket store.
 */
export function VariantBadge() {
  const t = useT();
  const variant = useUiVariant();
  const setVariant = useUiVariantStore((s) => s.setVariant);
  const [open, setOpen] = useState(false);

  if (ENABLED_VARIANTS.length < 2) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${t("uiab.label")}: ${variant}`}
        className="flex h-11 w-11 shrink-0 items-center justify-center"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-md border-2 border-foreground/70 text-sm font-bold">
          {variant}
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex flex-col justify-end bg-black/50"
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-label={t("uiab.choose")}
            onClick={(e) => e.stopPropagation()}
            className="rounded-t-2xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
          >
            <h2 className="text-base font-semibold">{t("uiab.choose")}</h2>
            <p className="mb-3 text-sm text-muted-foreground">{t("uiab.hint")}</p>
            <ul className="flex flex-col gap-2">
              {ENABLED_VARIANTS.map((v) => (
                <li key={v}>
                  <button
                    type="button"
                    onClick={() => {
                      setVariant(v);
                      setOpen(false);
                    }}
                    className={cn(
                      "flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 text-left text-base",
                      v === variant && "border-primary bg-primary/10",
                    )}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-md border-2 font-bold">
                      {v}
                    </span>
                    <span className="flex-1 font-medium">{t(`uiab.${v}`)}</span>
                    {v === variant && <Check className="h-5 w-5 text-primary" />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
