"use client";

import { IconMinus, IconPlus } from "./icons";

export function QtyStepper({
  value,
  min = 0,
  max,
  onChange,
  disabled,
  lessLabel,
  moreLabel,
  size = "md",
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (v: number) => void;
  disabled?: boolean;
  lessLabel: string;
  moreLabel: string;
  size?: "md" | "lg";
}) {
  const btn =
    (size === "lg" ? "h-12 w-12" : "h-11 w-11") +
    " grid place-items-center rounded-full bg-paper-2 text-ink transition-transform active:scale-90 disabled:opacity-40";
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" className={btn} aria-label={lessLabel} disabled={disabled || value <= min} onClick={() => onChange(value - 1)}>
        <IconMinus size={18} strokeWidth={2.4} />
      </button>
      <span className={`tnum min-w-[28px] text-center font-display font-bold ${size === "lg" ? "text-[22px]" : "text-[18px]"}`} aria-live="polite">
        {value}
      </span>
      <button type="button" className={btn} aria-label={moreLabel} disabled={disabled || value >= max} onClick={() => onChange(value + 1)}>
        <IconPlus size={18} strokeWidth={2.4} />
      </button>
    </div>
  );
}
