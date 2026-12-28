"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";

/**
 * Compact phone header: a back affordance, a title, and an optional action.
 * Deliberately one row — vertical space is the scarcest resource on this UI,
 * which is exactly what the desktop floor plan gets wrong on a phone.
 */
export function MHeader({
  title,
  backHref,
  onBack,
  backLabel,
  action,
}: {
  title: string;
  backHref?: string;
  /** In-screen back (e.g. the menu's dish list → its categories); wins over
   * backHref, which leaves the screen */
  onBack?: () => void;
  backLabel?: string;
  action?: React.ReactNode;
}) {
  return (
    // a flex sibling of the screen's scroll region, so it stays put without
    // needing sticky positioning
    <header className="flex min-h-14 shrink-0 items-center gap-1 border-b bg-card px-2">
      {onBack ? (
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel ?? "back"}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>
      ) : backHref && (
        <Link
          href={backHref}
          aria-label="back"
          className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent"
        >
          <ChevronLeft className="h-6 w-6" />
        </Link>
      )}
      <h1 className="min-w-0 flex-1 truncate px-1 text-lg font-semibold">
        {title}
      </h1>
      {action}
    </header>
  );
}
