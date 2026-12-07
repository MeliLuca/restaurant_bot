"use client";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useT } from "@/lib/i18n/use-translation";
import { CategoryPickList } from "./category-pick-list";
import type { Category } from "@/lib/database.types";

/**
 * What replaced the category chips. The chips were permanent chrome for an
 * occasional need — you pick a category when you first arrive, then browse or
 * search. So the categories moved behind one button, and the screen they gave
 * back went to the food.
 */

interface CategoryJumpProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  /** Items per category id, so a section's size is visible before jumping */
  counts: Map<string, number>;
  onPick: (categoryId: string) => void;
  /** Bottom sheet on the phone, centred panel at the till */
  variant: "sheet" | "dialog";
}

export function CategoryJump({
  open,
  onOpenChange,
  categories,
  counts,
  onPick,
  variant,
}: CategoryJumpProps) {
  const t = useT();
  const title = t("pos.jumpToCategory");

  const list = (
    <CategoryPickList
      categories={categories}
      counts={counts}
      onPick={(id) => {
        onPick(id);
        onOpenChange(false);
      }}
      variant={variant === "dialog" ? "tiles" : "rows"}
    />
  );

  if (variant === "dialog") {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl">
          <DialogTitle>{title}</DialogTitle>
          {list}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="h-[70dvh]">
        <div className="flex h-full flex-col">
          <SheetTitle className="shrink-0 px-4 pb-2 text-base">
            {title}
          </SheetTitle>
          <div className="min-h-0 flex-1 overflow-y-auto">{list}</div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
