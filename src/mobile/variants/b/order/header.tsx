"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { VariantBadge } from "@/mobile/variants/variant-badge";
import { VarModeBadge } from "@/mobile/variants/var-mode-badge";

/**
 * Variant B header: one low row where the table number is the dominant,
 * always-visible element ("Tavolo" small, "32" large). Same back rules as
 * MHeader: an in-screen onBack wins over the backHref that leaves the screen.
 */
export function OrderHeaderB({
  prefix,
  title,
  backHref,
  onBack,
  backLabel,
  action,
}: {
  /** Small word in front of the title ("Tavolo"); none for a take-away */
  prefix?: string;
  title: string;
  backHref?: string;
  onBack?: () => void;
  backLabel?: string;
  action?: React.ReactNode;
}) {
  const backClass =
    "flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent";
  return (
    <header className="flex h-12 shrink-0 items-center gap-1 border-b bg-card px-1">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel ?? "back"}
          className={backClass}
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
      ) : (
        backHref && (
          <Link href={backHref} aria-label="back" className={backClass}>
            <ChevronLeft className="h-6 w-6" />
          </Link>
        )
      )}
      <h1 className="flex min-w-fit flex-1 items-baseline gap-1.5 leading-none">
        {prefix && (
          <span className="shrink-0 text-sm font-medium text-muted-foreground">
            {prefix}
          </span>
        )}
        <span className="whitespace-nowrap py-1 text-2xl font-bold tabular-nums tracking-tight">
          {title}
        </span>
      </h1>
      {/* the table number never gives way: the action shrinks instead */}
      <div className="flex min-w-0 shrink items-center overflow-hidden [&_button]:max-w-[9.5rem] [&_button]:truncate">
        {action}
      </div>
      <VarModeBadge />
      <VariantBadge />
    </header>
  );
}
