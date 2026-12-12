"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";
import {
  ENABLED_VAR_MODES,
  useVarMode,
  useVarModeStore,
} from "./var-mode-store";

/**
 * The V1/V2 variation-test switch, just left of the A/B/C badge. Same sheet
 * as that one; the choice only changes the piece picker of a long press.
 */
export function VarModeBadge() {
  const t = useT();
  const variant = useVarMode();
  const setVariant = useVarModeStore((s) => s.setVarMode);
  const [open, setOpen] = useState(false);

  if (ENABLED_VAR_MODES.length < 2) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${t("uiab.var.label")}: ${variant}`}
        className="flex h-11 w-11 shrink-0 items-center justify-center"
      >
        <span className="flex h-7 min-w-7 px-1 items-center justify-center rounded-md border-2 border-foreground/70 text-sm font-bold">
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
            aria-label={t("uiab.var.choose")}
            onClick={(e) => e.stopPropagation()}
            className="rounded-t-2xl bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]"
          >
            <h2 className="text-base font-semibold">{t("uiab.var.choose")}</h2>
            <p className="mb-3 text-sm text-muted-foreground">{t("uiab.var.hint")}</p>
            <ul className="flex flex-col gap-2">
              {ENABLED_VAR_MODES.map((v) => (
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
                    <span className="flex h-8 min-w-8 px-1 items-center justify-center rounded-md border-2 font-bold">
                      {v}
                    </span>
                    <span className="flex-1 font-medium">{t(`uiab.var.${v}`)}</span>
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
