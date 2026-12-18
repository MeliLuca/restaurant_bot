"use client";

import type { ReactNode } from "react";
import { useLongPress } from "@/hooks/use-long-press";
import { cn } from "@/lib/utils";

/**
 * A ticket row's body in the phone review: a long press opens that row's
 * variations, for all the pieces on it (spec
 * 2026-12-18-righe-uguali-raggruppate).
 * Taps pass straight through to whatever the children do; only the click
 * the browser sends after a long press is swallowed, in the capture phase,
 * so a row button underneath does not also toggle. Same fill feedback as a
 * menu row. Without `onLongPress` it is a plain wrapper.
 */
export function LinePressArea({
  onLongPress,
  className,
  children,
}: {
  onLongPress?: () => void;
  className?: string;
  children: ReactNode;
}) {
  const { pressing, handlers } = useLongPress(() => {}, onLongPress);
  if (!onLongPress) return <div className={className}>{children}</div>;
  const { onClick, ...pointer } = handlers;
  return (
    <div
      {...pointer}
      onClickCapture={(e) => {
        onClick(e);
        if (e.defaultPrevented) e.stopPropagation();
      }}
      className={cn(
        "relative select-none [-webkit-touch-callout:none]",
        className,
      )}
    >
      {pressing && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 origin-left bg-primary/15 animate-long-press-fill"
        />
      )}
      {children}
    </div>
  );
}
