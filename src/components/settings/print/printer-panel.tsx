"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { errorText } from "@/lib/settings/error-text";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EditPanel } from "@/components/settings/shared/edit-panel";
import type { PaperSize, Printer, PrinterType } from "@/lib/database.types";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { useT } from "@/lib/i18n/use-translation";
import { createPrinter, updatePrinter } from "@/lib/settings-api";
import { cn } from "@/lib/utils";

const PRINTER_TYPES: { value: PrinterType; hintKey: TranslationKey }[] = [
  { value: "CASSA", hintKey: "printers.hintCassa" },
  { value: "CUCINA", hintKey: "printers.hintCucina" },
  { value: "BAR", hintKey: "printers.hintBar" },
];

const IP_PATTERN = /^\d{1,3}(\.\d{1,3}){3}$/;

const toForm = (p: Printer | null) => ({
  name: p?.name ?? "",
  local_ip: p?.local_ip ?? "",
  port: String(p?.port ?? 9100),
  printer_type: p?.printer_type ?? ("CUCINA" as PrinterType),
  paper_size: p?.paper_size ?? ("80mm" as PaperSize),
  print_prices: p?.print_prices ?? true,
  print_grand_total: p?.print_grand_total ?? true,
  print_legal_footer: p?.print_legal_footer ?? false,
  header_text: p?.header_text ?? "",
  footer_text: p?.footer_text ?? "",
  extra_feed_lines: String(p?.extra_feed_lines ?? 0),
});
type Form = ReturnType<typeof toForm>;

/** A whole number within the limits, or null */
function wholeNumber(text: string, min: number, max: number): number | null {
  const n = Number(text);
  return text.trim() !== "" && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

export function PrinterPanel({
  open,
  printer,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** null = a new one */
  printer: Printer | null;
  onClose: () => void;
  onSaved: () => Promise<unknown>;
}) {
  const t = useT();
  const [initial, setInitial] = useState<Form>(() => toForm(null));
  const [form, setForm] = useState<Form>(initial);
  /** What the title says: kept while the panel slides out */
  const [title, setTitle] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const next = toForm(printer);
    setInitial(next);
    setForm(next);
    setShowErrors(false);
    setTitle(
      printer ? t("printers.editPrinter", { name: printer.name }) : t("printers.newPrinter"),
    );
  }, [open, printer, t]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const port = wholeNumber(form.port, 1, 65535);
  const feed = wholeNumber(form.extra_feed_lines, 0, 10);
  const errors = {
    name: form.name.trim() ? null : t("printers.printerNameRequired"),
    local_ip: IP_PATTERN.test(form.local_ip.trim()) ? null : t("printers.validIpv4"),
    port: port === null ? t("printers.portRange") : null,
    extra_feed_lines: feed === null ? t("printers.blankLinesRange") : null,
  };
  const isCassa = form.printer_type === "CASSA";

  async function save() {
    if (errors.name || errors.local_ip || port === null || feed === null) {
      setShowErrors(true);
      return;
    }
    const fields = {
      ...form,
      name: form.name.trim(),
      local_ip: form.local_ip.trim(),
      port,
      header_text: form.header_text.trim(),
      footer_text: form.footer_text.trim(),
      extra_feed_lines: feed,
    };
    setBusy(true);
    try {
      if (printer) await updatePrinter(printer.id, fields);
      else await createPrinter(fields);
      await onSaved();
      toast.success(t("printers.printerSaved", { name: fields.name }));
      onClose();
    } catch (e) {
      toast.error(errorText(e, t, t("common.saveFailed")));
    } finally {
      setBusy(false);
    }
  }

  const field = (
    key: "name" | "local_ip" | "port" | "header_text" | "footer_text" | "extra_feed_lines",
    label: string,
    props: React.ComponentProps<typeof Input> = {},
  ) => {
    const error = showErrors && key in errors ? errors[key as keyof typeof errors] : null;
    return (
      <div className="grid content-start gap-2">
        <Label htmlFor={`printer-${key}`}>{label}</Label>
        <Input
          id={`printer-${key}`}
          value={form[key]}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `printer-${key}-error` : undefined}
          onChange={(e) => set(key, e.target.value)}
          {...props}
          className={cn("h-11", error && "border-destructive")}
        />
        {error && (
          <p id={`printer-${key}-error`} role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    );
  };

  return (
    <EditPanel
      open={open}
      title={title}
      dirty={JSON.stringify(form) !== JSON.stringify(initial)}
      busy={busy}
      onClose={onClose}
      onSave={() => void save()}
    >
      {field("name", t("printers.name"), {
        placeholder: t("printers.namePlaceholder"),
        autoFocus: true,
      })}
      <div className="grid grid-cols-[1fr_7rem] gap-3">
        {field("local_ip", t("printers.localIp"), {
          placeholder: "192.168.1.200",
          inputMode: "decimal",
        })}
        {field("port", t("printers.port"), { inputMode: "numeric" })}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="printer-type">{t("printers.ticketType")}</Label>
        <Select
          value={form.printer_type}
          onValueChange={(v) => set("printer_type", v as PrinterType)}
        >
          <SelectTrigger id="printer-type" className="h-11 min-w-0 [&>span]:truncate">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRINTER_TYPES.map((pt) => (
              <SelectItem key={pt.value} value={pt.value} className="min-h-11">
                {t("printers.ticketOption", { type: pt.value, hint: t(pt.hintKey) })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="printer-paper">{t("printers.paperWidth")}</Label>
        <Select value={form.paper_size} onValueChange={(v) => set("paper_size", v as PaperSize)}>
          <SelectTrigger id="printer-paper" className="h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="80mm" className="min-h-11">
              {t("printers.paper80")}
            </SelectItem>
            <SelectItem value="58mm" className="min-h-11">
              {t("printers.paper58")}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>

      <fieldset className="flex flex-col gap-4 rounded-xl border p-3">
        <legend className="px-1 text-sm font-medium">{t("settingsPrint.legacyOptions")}</legend>
        <div className="flex flex-col gap-1">
          <OptionCheckbox
            id="opt-prices"
            label={t("printers.optPrices")}
            checked={form.print_prices}
            onChange={(v) => set("print_prices", v)}
            disabled={!isCassa}
            disabledHint={t("printers.optPricesHint")}
          />
          <OptionCheckbox
            id="opt-total"
            label={t("printers.optTotal")}
            checked={form.print_grand_total}
            onChange={(v) => set("print_grand_total", v)}
            disabled={!isCassa}
            disabledHint={t("printers.optTotalHint")}
          />
          <OptionCheckbox
            id="opt-legal"
            label={t("printers.optLegal")}
            checked={form.print_legal_footer}
            onChange={(v) => set("print_legal_footer", v)}
            disabled={!isCassa}
            disabledHint={t("printers.optLegalHint")}
          />
        </div>
        {field("header_text", t("printers.extraHeader"), { placeholder: t("printers.phHeader") })}
        {field("footer_text", t("printers.extraFooter"), { placeholder: t("printers.phFooter") })}
        {field("extra_feed_lines", t("printers.blankLinesLabel"), { inputMode: "numeric" })}
      </fieldset>
    </EditPanel>
  );
}

function OptionCheckbox({
  id,
  label,
  checked,
  onChange,
  disabled,
  disabledHint,
}: {
  id: string;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  disabledHint?: string;
}) {
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-1 text-sm",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <input
        id={id}
        type="checkbox"
        className="h-5 w-5 shrink-0 accent-primary"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        {label}
        {disabled && disabledHint && (
          <span className="block text-xs text-muted-foreground">
            {disabledHint}
          </span>
        )}
      </span>
    </label>
  );
}
