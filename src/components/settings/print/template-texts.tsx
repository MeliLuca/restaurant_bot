"use client";

// "Testi": one field per text block, the only place where a text is written.

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { visibilityBadges } from "@/components/settings/print-template-blocks";
import { RECEIPT_DETAILS_HREF } from "./receipt-details";
import { useT } from "@/lib/i18n/use-translation";
import type { TextBlock } from "@/lib/printing/template";
import { MAX_TEXT_LENGTH } from "@/lib/settings/print-templates";
import { cn } from "@/lib/utils";

export function TemplateTexts({
  blocks,
  canManage,
  selectedId,
  focusRequest,
  onFocused,
  onSelect,
  onChange,
}: {
  blocks: TextBlock[];
  canManage: boolean;
  selectedId: string | null;
  /** A block whose field must take the focus; cleared with `onFocused` */
  focusRequest: string | null;
  onFocused: () => void;
  onSelect: (id: string) => void;
  onChange: (id: string, text: string) => void;
}) {
  const t = useT();
  const fields = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    if (!focusRequest) return;
    const field = fields.current[focusRequest];
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
    onFocused();
  }, [focusRequest, onFocused]);

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      {blocks.length === 0 && (
        <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          {t("settingsPrint.noTextBlocks")}
          {canManage && ` ${t("settingsPrint.noTextBlocksManage")}`}
        </p>
      )}
      {blocks.map((b, i) => (
        <div key={b.id} className="grid gap-2">
          <Label htmlFor={`txt-${b.id}`} className="flex flex-wrap items-center gap-2 text-base">
            {b.label || t("settingsPrint.untitled", { n: i + 1 })}
            {b.hidden && (
              <Badge variant="outline" className="font-normal">
                {t("printTemplates.hiddenBadge")}
              </Badge>
            )}
            {visibilityBadges(b, t).map((badge) => (
              <Badge key={badge} variant="secondary" className="font-normal">
                {badge}
              </Badge>
            ))}
          </Label>
          <textarea
            id={`txt-${b.id}`}
            ref={(el) => {
              fields.current[b.id] = el;
            }}
            className={cn(
              "min-h-20 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring md:text-sm",
              selectedId === b.id && "ring-1 ring-ring",
            )}
            value={b.text}
            maxLength={MAX_TEXT_LENGTH}
            onFocus={() => onSelect(b.id)}
            onChange={(e) => onChange(b.id, e.target.value)}
          />
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-x-4 text-sm">
        <p className="text-muted-foreground">{t("settingsPrint.companyHint")}</p>
        {canManage && (
          <Link
            href={RECEIPT_DETAILS_HREF}
            className="inline-flex min-h-11 items-center font-medium underline underline-offset-4"
          >
            {t("settingsPrint.receiptEdit")}
          </Link>
        )}
      </div>
    </div>
  );
}
