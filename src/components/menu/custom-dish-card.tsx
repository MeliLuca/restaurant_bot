"use client";

// The "su misura" card above the menu search results: the dish the waiter
// described, as a variation of a menu dish or an off-menu line, with its price.

import { useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/constants";
import { useT } from "@/lib/i18n/use-translation";
import {
  draftToTicketLines,
  draftUnitPrice,
  type DraftLine,
} from "@/lib/ai/order/ticket";
import type { CustomDishProposal, CustomItemResponse } from "@/lib/ai/contracts/order";
import { usePermission } from "@/stores/auth-store";
import { useTicketStore } from "@/stores/ticket-store";

export function CustomDishCard({
  proposal,
  onAdded,
}: {
  proposal: CustomDishProposal;
  onAdded?: () => void;
}) {
  const t = useT();
  const canTakeOrders = usePermission("take_orders");
  const [busy, setBusy] = useState(false);
  const adding = useRef(false);
  if (!canTakeOrders) return null;

  // a base that takes no variations can only go off menu
  const mode = proposal.base.allowsVariations ? proposal.mode : "custom";
  const draft: DraftLine = {
    key: "suggestion",
    kind: "custom",
    proposal,
    quantity: 1,
    mode,
    price: proposal.price,
  };
  const price = draftUnitPrice(draft);
  const offMenu = mode === "custom";
  const unknownWords = proposal.ingredients.filter((i) => !i.ingredientId).map((i) => i.name);

  async function add() {
    if (adding.current) return;
    adding.current = true;
    setBusy(true);
    try {
      const placeholders: Record<string, string> = {};
      if (offMenu) {
        const res = await fetch("/api/menu/custom-item", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ categoryId: proposal.categoryId }),
          cache: "no-store",
        });
        const item = (await res.json().catch(() => null)) as CustomItemResponse | null;
        if (!res.ok || !item) throw new Error(`HTTP ${res.status}`);
        placeholders[proposal.categoryId] = item.menuItemId;
      }
      const lines = draftToTicketLines([draft], placeholders, "search");
      if (lines.length === 0) return;
      useTicketStore.getState().addLines(lines);
      onAdded?.();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      adding.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-violet-300 bg-violet-50 p-3 dark:border-violet-800 dark:bg-violet-950/40">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-medium text-violet-700 dark:text-violet-300">
            <Sparkles className="h-4 w-4 shrink-0" />
            {t("customDish.title")}
            {offMenu && (
              <span className="rounded bg-violet-200 px-1.5 text-xs dark:bg-violet-900">
                {t("customDish.offMenu")}
              </span>
            )}
          </div>
          <div className="mt-0.5 break-words font-semibold">
            {offMenu ? proposal.name : proposal.base.name}
          </div>
          {!offMenu && proposal.base.caption && (
            <div className="break-words text-sm text-muted-foreground">
              {proposal.base.caption}
            </div>
          )}
        </div>
        <div className="shrink-0 text-lg font-semibold tabular-nums">
          {formatMoney(price)}
        </div>
      </div>
      {!offMenu && (proposal.modifiers.length > 0 || unknownWords.length > 0) && (
        <ul className="mt-1 space-y-0.5 text-sm">
          {proposal.modifiers.map((m) => (
            <li key={`${m.isRemoval ? "-" : "+"}${m.ingredientId}`} className="break-words">
              {m.isRemoval ? "− " : "+ "}
              {m.name}
            </li>
          ))}
          {unknownWords.map((w) => (
            <li key={`note-${w}`} className="break-words text-muted-foreground">
              + {w} ({t("customDish.note")})
            </li>
          ))}
        </ul>
      )}
      <div className="mt-2 flex justify-end">
        <Button size="lg" className="h-11" disabled={busy} onClick={() => void add()}>
          {t("customDish.add")}
        </Button>
      </div>
    </div>
  );
}
