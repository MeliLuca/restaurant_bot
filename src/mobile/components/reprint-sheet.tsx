"use client";

// Ristampa comande (2026-12-18), phone: a bottom sheet with the bill's
// printed comande (reprinted as they were) and its sent dishes (pick some,
// one new slip per station). Both print under a RISTAMPA banner.

import { useEffect, useState } from "react";
import { Check, Printer } from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ReprintComandeList } from "@/components/printing/reprint-comande-list";
import { useReprint } from "@/hooks/use-reprint";
import type { OrderItemWithName } from "@/lib/api";
import { orderItemLabel } from "@/lib/menu-display";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

export function ReprintSheet({
  orderId,
  items,
  open,
  onClose,
}: {
  orderId: string;
  items: OrderItemWithName[];
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const { comande, loading, busy, reprintJob, reprintItems } = useReprint(orderId, { enabled: open });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!open) setPicked(new Set());
  }, [open]);

  const dishes = items.filter((i) => !i.menu_items?.is_coperto);
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" className="flex max-h-[85vh] flex-col gap-3 p-4">
        <SheetTitle className="text-xl font-bold">{t("reprint.title")}</SheetTitle>
        <Tabs defaultValue="comande" className="flex min-h-0 flex-1 flex-col">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="comande">{t("reprint.tabComande")}</TabsTrigger>
            <TabsTrigger value="items">{t("reprint.tabItems")}</TabsTrigger>
          </TabsList>
          <TabsContent value="comande" className="min-h-0 flex-1 overflow-y-auto">
            <ReprintComandeList comande={comande} loading={loading} busy={busy} onReprint={(id) => void reprintJob(id)} />
          </TabsContent>
          <TabsContent value="items" className="flex min-h-0 flex-1 flex-col gap-3">
            {dishes.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("reprint.noItems")}</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">{t("reprint.itemsHint")}</p>
                <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
                  {dishes.map((i) => {
                    const label = orderItemLabel(i.menu_items, t("floor.itemFallback"), i.custom_name);
                    const on = picked.has(i.id);
                    return (
                      <li key={i.id}>
                        <button
                          type="button"
                          onClick={() => toggle(i.id)}
                          aria-pressed={on}
                          className="flex min-h-12 w-full items-center gap-3 py-2 text-left"
                        >
                          <span
                            className={cn(
                              "flex h-6 w-6 shrink-0 items-center justify-center rounded border",
                              on && "border-primary bg-primary text-primary-foreground",
                            )}
                          >
                            {on && <Check className="h-4 w-4" />}
                          </span>
                          <span className="w-8 shrink-0 font-semibold tabular-nums">{i.quantity}×</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">
                              {label.title + (i.fraction_of ? ` (1/${i.fraction_of})` : "")}
                            </span>
                            {label.ingredients && (
                              <span className="block truncate text-xs text-muted-foreground">{label.ingredients}</span>
                            )}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button
                  type="button"
                  disabled={busy || picked.size === 0}
                  onClick={async () => {
                    if (await reprintItems(Array.from(picked))) onClose();
                  }}
                  className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary text-base font-semibold text-primary-foreground disabled:opacity-50"
                >
                  <Printer className="h-5 w-5" />
                  {t("reprint.buttonCount", { count: picked.size })}
                </button>
              </>
            )}
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
