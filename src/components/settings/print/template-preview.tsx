"use client";

// The one live preview of a template: the paper, plus which example ticket is
// shown on it (table or take-away; conto, pre-conto or partial payment).

import { useMemo } from "react";
import { Pills } from "./pills";
import { ReceiptPreview } from "@/components/printing/receipt-preview";
import type { RestaurantSettings } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { layoutTicket } from "@/lib/printing/layout";
import { sampleTicket, type SampleService } from "@/lib/printing/sample";
import type { ContoVariant, PrintTemplate } from "@/lib/printing/template";

export type Sample = { variant: ContoVariant; service: SampleService };

export function previewDoc(template: PrintTemplate, company: RestaurantSettings, sample?: Sample) {
  const ticket = sampleTicket({
    kind: template.kind === "CONTO" ? "CASSA" : "CUCINA",
    company,
    ...sample,
  });
  return layoutTicket(template, ticket, company, template.paperSize);
}

export function TemplatePreview({
  template,
  company,
  sample,
  onSample,
  selectedBlockId,
  onSelectBlock,
}: {
  template: PrintTemplate;
  company: RestaurantSettings;
  sample: Sample;
  onSample: (sample: Sample) => void;
  selectedBlockId: string | null;
  onSelectBlock: (id: string) => void;
}) {
  const t = useT();
  const doc = useMemo(() => previewDoc(template, company, sample), [template, company, sample]);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Pills<SampleService>
          label={t("printTemplates.sample")}
          value={sample.service}
          onChange={(service) => onSample({ ...sample, service })}
          options={[
            { value: "table", label: t("printTemplates.sampleTable") },
            { value: "takeaway", label: t("printTemplates.sampleTakeaway") },
          ]}
        />
        {template.kind === "CONTO" && (
          <Pills<ContoVariant>
            label={t("printTemplates.variantsLabel")}
            value={sample.variant}
            onChange={(variant) => onSample({ ...sample, variant })}
            options={[
              { value: "CONTO", label: t("printTemplates.variantConto") },
              { value: "PRECONTO", label: t("printTemplates.variantPreconto") },
              { value: "PARZIALE", label: t("printTemplates.variantParziale") },
            ]}
          />
        )}
      </div>
      <div className="overflow-x-auto rounded-xl bg-muted/50 p-4 lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto">
        <ReceiptPreview
          className="w-fit min-w-full"
          doc={doc}
          paper={template.paperSize}
          selectedBlockId={selectedBlockId}
          onSelectBlock={onSelectBlock}
          cutLabel={t("printTemplates.cutMarker")}
          tearLabel={t("printTemplates.tearMarker")}
          overflowLabel={t("printTemplates.overflow")}
        />
      </div>
    </div>
  );
}
