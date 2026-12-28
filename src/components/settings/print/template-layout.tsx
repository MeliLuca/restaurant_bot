"use client";

// "Disposizione": name, paper and test print on top, then the block list and
// the properties of the selected block. Below 2xl list and properties share one
// column as tabs, and below lg the preview becomes a third tab (`showPreview`
// tells the editor, which owns the one preview).

import { useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Printer as PrinterIcon } from "lucide-react";
import { errorText } from "@/lib/settings/error-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BlockList } from "@/components/settings/print-template-blocks";
import {
  BlockProperties,
  TemplateSettings,
} from "@/components/settings/print-template-properties";
import { Pills } from "./pills";
import type { Sample } from "./template-preview";
import { printTest } from "@/lib/api";
import type { PaperSize, Printer } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import type { BlockType, PrintTemplate, TemplateBlock } from "@/lib/printing/template";
import { createBlock, newBlockId } from "@/lib/printing/template";
import { cn } from "@/lib/utils";

export type LayoutTab = "blocks" | "props" | "preview";

export function TemplateToolbar({
  template,
  printers,
  sample,
  onChange,
}: {
  template: PrintTemplate;
  printers: Printer[];
  sample: Sample;
  onChange: (patch: Partial<PrintTemplate>) => void;
}) {
  const t = useT();
  const [printing, setPrinting] = useState(false);
  // the printers this kind of document can reach: a conto only prints on CASSA
  const testPrinters = printers.filter(
    (p) => p.is_active && (template.kind === "COMANDA" || p.printer_type === "CASSA"),
  );
  const [testPrinterId, setTestPrinterId] = useState(testPrinters[0]?.id ?? "");

  async function testPrint() {
    const printer = printers.find((p) => p.id === testPrinterId);
    if (!printer) return;
    setPrinting(true);
    try {
      const [job] = await printTest(printer.id, { template, ...sample });
      if (job?.ok) toast.success(t("printTemplates.testSent", { name: printer.name }));
      else
        toast.error(
          t("printers.unreachable", {
            name: printer.name,
            error: job?.error ?? t("printers.unknownError"),
          }),
        );
    } catch (e) {
      toast.error(errorText(e, t, t("printers.testPrintFailed")));
    } finally {
      setPrinting(false);
    }
  }

  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border bg-muted/30 p-3">
      <div className="grid w-full gap-1.5 sm:w-64">
        <Label htmlFor="tpl-name">{t("printTemplates.nameLabel")}</Label>
        <Input
          id="tpl-name"
          className="h-11 bg-background"
          aria-invalid={!template.name.trim()}
          value={template.name}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </div>
      <div className="grid gap-1.5">
        <span className="text-sm font-medium leading-none">{t("printTemplates.paper")}</span>
        <Pills<PaperSize>
          label={t("printTemplates.paper")}
          className="-my-1"
          value={template.paperSize}
          onChange={(paperSize) => onChange({ paperSize })}
          options={[
            { value: "80mm", label: "80mm" },
            { value: "58mm", label: "58mm" },
          ]}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2 xl:ml-auto">
        {testPrinters.length === 0 ? (
          <span className="flex min-h-11 items-center text-sm text-muted-foreground">
            {t("printTemplates.noPrinters")}
          </span>
        ) : (
          <>
            <Select value={testPrinterId} onValueChange={setTestPrinterId}>
              <SelectTrigger
                className="h-11 w-44 bg-background"
                aria-label={t("printTemplates.testPrinter")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {testPrinters.map((p) => (
                  <SelectItem key={p.id} value={p.id} className="min-h-11">
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              className="h-11 bg-background"
              onClick={() => void testPrint()}
              disabled={printing || !testPrinterId}
            >
              <PrinterIcon /> {t("printTemplates.testPrint")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

export function TemplateLayout({
  template,
  setTemplate,
  selectedId,
  onSelect,
  tab,
  onTab,
  onEditText,
}: {
  template: PrintTemplate;
  setTemplate: React.Dispatch<React.SetStateAction<PrintTemplate>>;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  tab: LayoutTab;
  onTab: (tab: LayoutTab) => void;
  onEditText: (id: string) => void;
}) {
  const t = useT();
  const selected = template.blocks.find((b) => b.id === selectedId) ?? null;

  const setBlocks = (fn: (blocks: TemplateBlock[]) => TemplateBlock[]) =>
    setTemplate((cur) => ({ ...cur, blocks: fn(cur.blocks) }));

  function updateBlock(id: string, patch: Partial<TemplateBlock>) {
    setBlocks((blocks) =>
      blocks.map((b) => (b.id === id ? ({ ...b, ...patch } as TemplateBlock) : b)),
    );
  }

  /** After the given block, or at the end */
  function insertAfter(id: string | null, block: TemplateBlock) {
    setBlocks((blocks) => {
      const at = blocks.findIndex((b) => b.id === id);
      if (at < 0) return [...blocks, block];
      return [...blocks.slice(0, at + 1), block, ...blocks.slice(at + 1)];
    });
    onSelect(block.id);
  }

  function duplicateBlock(id: string) {
    const src = template.blocks.find((b) => b.id === id);
    if (src) insertAfter(id, { ...structuredClone(src), id: newBlockId() });
  }

  function removeBlock(id: string) {
    const at = template.blocks.findIndex((b) => b.id === id);
    if (at < 0) return;
    const removed = template.blocks[at];
    setBlocks((blocks) => blocks.filter((b) => b.id !== id));
    if (selectedId === id) onSelect(null);
    toast(t("settingsPrint.blockRemoved"), {
      action: {
        label: t("settingsPrint.undo"),
        onClick: () =>
          setBlocks((blocks) =>
            // already back (Annulla in the save bar), or its twin was added since
            blocks.some(
              (b) =>
                b.id === id ||
                (b.type === removed.type && (b.type === "items" || b.type === "totals")),
            )
              ? blocks
              : [...blocks.slice(0, at), removed, ...blocks.slice(at)],
          ),
      },
    });
  }

  const title = (text: string) => (
    <h2 className="mb-3 hidden text-sm font-semibold 2xl:block">{text}</h2>
  );

  return (
    <>
      <Pills<LayoutTab>
        label={t("settingsPrint.viewLayout")}
        className="flex lg:col-span-1 2xl:hidden"
        value={tab}
        onChange={onTab}
        options={[
          { value: "blocks", label: t("printTemplates.blocks") },
          { value: "props", label: t("printTemplates.properties") },
          { value: "preview", label: t("printTemplates.preview"), className: "lg:hidden" },
        ]}
      />
      <div
        className={cn(
          "gap-6 2xl:grid 2xl:grid-cols-[minmax(300px,1fr)_minmax(320px,400px)]",
          tab === "preview" && "hidden lg:block",
        )}
      >
        <section className={cn(tab === "props" && "hidden", "2xl:block")}>
          {title(t("printTemplates.blocks"))}
          <BlockList
            blocks={template.blocks}
            kind={template.kind}
            selectedId={selectedId}
            onSelect={onSelect}
            onReorder={(blocks) => setBlocks(() => blocks)}
            onToggleHidden={(id) =>
              updateBlock(id, {
                hidden: template.blocks.find((b) => b.id === id)?.hidden ? undefined : true,
              })
            }
            onDuplicate={duplicateBlock}
            onRemove={removeBlock}
            onAdd={(type: BlockType) => insertAfter(selectedId, createBlock(type, template.kind))}
          />
        </section>
        <section className={cn(tab !== "props" && "hidden", "2xl:block")}>
          {title(t("printTemplates.properties"))}
          <div className="flex flex-col gap-4 rounded-xl border p-4">
            {selected ? (
              <>
                <Button
                  variant="ghost"
                  className="h-11 justify-start self-start px-2"
                  onClick={() => onSelect(null)}
                >
                  <ArrowLeft /> {t("printTemplates.templateSettings")}
                </Button>
                <BlockProperties
                  block={selected}
                  kind={template.kind}
                  onChange={(patch) => updateBlock(selected.id, patch)}
                  onEditText={() => onEditText(selected.id)}
                />
              </>
            ) : (
              <TemplateSettings
                template={template}
                onChange={(patch) => setTemplate((cur) => ({ ...cur, ...patch }))}
              />
            )}
          </div>
        </section>
      </div>
    </>
  );
}
