"use client";

import { Fragment } from "react";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/use-translation";

// Logo palette (brand/GUIDA.md): same hue on both themes, lighter tint on dark
const RED = "text-[#A92F20] dark:text-[#E4685A]";
const AZURE = "text-[#3E97D3] dark:text-[#8CCBF2]";
const BLUE = "text-[#2B5597] dark:text-[#6C97E0]";
const GOLD = "text-[#D9971A] dark:text-[#F6BC45]";

/** Order chosen with the owner: it ends on the colour of the "e" */
const TAGLINE_COLORS = [AZURE, BLUE, GOLD, RED];

/** Product name with the red "e" */
export function BrandName({ className }: { className?: string }) {
  const name = useT()("nav.brand");
  return (
    <span className={cn("font-bold leading-none tracking-tight", className)}>
      <span className="sr-only">{name}</span>
      <span aria-hidden>
        <span className={RED}>{name.slice(0, 1)}</span>
        {name.slice(1)}
      </span>
    </span>
  );
}

/** The four words behind P-I-N-O, coloured initials. Login screen only. */
export function BrandTagline({ className }: { className?: string }) {
  const tagline = useT()("auth.tagline");
  return (
    <span className={cn("whitespace-nowrap text-sm text-muted-foreground", className)}>
      <span className="sr-only">{tagline}</span>
      <span aria-hidden>
        {tagline.split(" · ").map((word, i) => (
          <Fragment key={word}>
            {i > 0 && " · "}
            <span className={cn("font-bold", TAGLINE_COLORS[i])}>{word.slice(0, 1)}</span>
            {word.slice(1)}
          </Fragment>
        ))}
      </span>
    </span>
  );
}
