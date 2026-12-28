"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PrinterPanel } from "@/components/settings/print/printer-panel";
import { ConfirmDeleteDialog } from "@/components/settings/shared/confirm-delete-dialog";
import { printTest } from "@/lib/api";
import { deletePrinter, updatePrinter } from "@/lib/settings-api";
import type { Printer, PrintTemplateKind, PrintTemplateRow } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

/** The network printers, whether they are on and the template each one uses.
 *  Name, address and options are edited in the side panel. */
export function PrintersManager({
  printers,
  templates,
  onChanged,
}: {
  printers: Printer[];
  templates: PrintTemplateRow[];
  onChanged: () => Promise<unknown>;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<{ printer: Printer | null } | null>(null);
  const [deleting, setDeleting] = useState<Printer | null>(null);

  async function run(action: () => Promise<void>, success: string) {
    setBusy(true);
    try {
      await action();
      await onChanged();
      toast.success(success);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("common.somethingWrong"));
    } finally {
      setBusy(false);
    }
  }

  async function handleTestPrint(printer: Printer) {
    setBusy(true);
    try {
      const [job] = await printTest(printer.id);
      if (job?.ok) toast.success(t("printers.testSent", { name: printer.name }));
      else
        toast.error(
          t("printers.unreachable", {
            name: printer.name,
            error: job?.error ?? t("printers.unknownError"),
          }),
        );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("printers.testPrintFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold">{t("printers.networkPrinters")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("settingsPrint.printersIntro")}
            {printers.length > 0 &&
              ` ${t("settingsPrint.printersActive", {
                active: printers.filter((p) => p.is_active).length,
                total: printers.length,
              })}.`}
          </p>
        </div>
        <Button className="h-11" disabled={busy} onClick={() => setPanel({ printer: null })}>
          <Plus /> {t("printers.addPrinter")}
        </Button>
      </div>

      {printers.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t("printers.noPrinters")}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {printers.map((p) => (
            <li key={p.id} className="flex flex-col gap-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1 basis-52">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{p.name}</span>
                    <Badge variant="secondary">{p.printer_type}</Badge>
                  </div>
                  <div className="truncate text-sm text-muted-foreground">
                    {p.local_ip}:{p.port} · {p.paper_size}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={p.is_active}
                  aria-label={p.name}
                  disabled={busy}
                  title={t("printers.toggleSendHint")}
                  onClick={() =>
                    run(
                      () => updatePrinter(p.id, { is_active: !p.is_active }),
                      p.is_active
                        ? t("printers.deactivated", { name: p.name })
                        : t("printers.activated", { name: p.name }),
                    )
                  }
                  className={cn(
                    "min-h-11 min-w-20 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                    p.is_active
                      ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                      : "border-foreground/20 bg-muted text-muted-foreground",
                  )}
                >
                  {p.is_active ? t("printers.active") : t("printers.off")}
                </button>
                <Button
                  variant="outline"
                  className="h-11 shrink-0"
                  disabled={busy}
                  onClick={() => handleTestPrint(p)}
                >
                  {t("printers.testPrint")}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11 shrink-0"
                  aria-label={t("printers.editAria", { name: p.name })}
                  disabled={busy}
                  onClick={() => setPanel({ printer: p })}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11 shrink-0 text-muted-foreground"
                  aria-label={t("printers.deleteAria", { name: p.name })}
                  disabled={busy}
                  onClick={() => setDeleting(p)}
                >
                  <Trash2 />
                </Button>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <TemplateSelect
                  kind="COMANDA"
                  printer={p}
                  templates={templates}
                  disabled={busy}
                  onChange={(id) =>
                    run(
                      () => updatePrinter(p.id, { comanda_template_id: id }),
                      t("printers.templateAssigned", { name: p.name }),
                    )
                  }
                />
                {p.printer_type === "CASSA" && (
                  <TemplateSelect
                    kind="CONTO"
                    printer={p}
                    templates={templates}
                    disabled={busy}
                    onChange={(id) =>
                      run(
                        () => updatePrinter(p.id, { conto_template_id: id }),
                        t("printers.templateAssigned", { name: p.name }),
                      )
                    }
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <PrinterPanel
        open={panel !== null}
        printer={panel?.printer ?? null}
        onClose={() => setPanel(null)}
        onSaved={onChanged}
      />
      <ConfirmDeleteDialog
        open={deleting !== null}
        title={t("settingsPrint.deletePrinterTitle", { name: deleting?.name ?? "" })}
        confirmLabel={t("settingsPrint.deleteNamed", { name: deleting?.name ?? "" })}
        busy={busy}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          const p = deleting;
          return run(() => deletePrinter(p.id), t("printers.deleted", { name: p.name }));
        }}
      >
        <p className="text-sm">{t("settingsPrint.deletePrinterEffect")}</p>
      </ConfirmDeleteDialog>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Which print template a printer uses (null = built-in standard layout)
// ---------------------------------------------------------------------------

const STANDARD = "__standard";

function TemplateSelect({
  kind,
  printer,
  templates,
  disabled,
  onChange,
}: {
  kind: PrintTemplateKind;
  printer: Printer;
  templates: PrintTemplateRow[];
  disabled: boolean;
  onChange: (templateId: string | null) => void;
}) {
  const t = useT();
  const current =
    (kind === "COMANDA" ? printer.comanda_template_id : printer.conto_template_id) ?? STANDARD;
  return (
    <label className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      {kind === "COMANDA" ? t("printers.comandaTemplate") : t("printers.contoTemplate")}
      <Select
        value={current}
        disabled={disabled}
        onValueChange={(v) => v !== current && onChange(v === STANDARD ? null : v)}
      >
        <SelectTrigger className="h-11 w-56 text-sm text-foreground">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={STANDARD} className="min-h-11">{t("printers.standardOption")}</SelectItem>
          {templates
            .filter((tpl) => tpl.kind === kind)
            .map((tpl) => (
              <SelectItem key={tpl.id} value={tpl.id} className="min-h-11">
                {tpl.name}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </label>
  );
}
