"use client";

// "Comande e conti": the two built-in standard layouts (read-only, can be
// duplicated) plus every saved template, each with a thumbnail of the paper
// and the printers using it. Who may only edit the texts sees the saved ones,
// with nothing to create, duplicate or delete.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ReceiptPreview } from "@/components/printing/receipt-preview";
import { ReceiptDetails } from "@/components/settings/print/receipt-details";
import { previewDoc } from "@/components/settings/print/template-preview";
import { templateProblem } from "@/components/settings/print/use-template-draft";
import { ConfirmDeleteDialog } from "@/components/settings/shared/confirm-delete-dialog";
import type {
  Printer,
  PrintTemplateKind,
  PrintTemplateRow,
  RestaurantSettings,
} from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import type { PrintTemplate } from "@/lib/printing/template";
import { standardTemplate, templateFromRow } from "@/lib/printing/template";
import { printersUsing, textBlocksOf } from "@/lib/settings/print-templates";
import { createPrintTemplate, deletePrintTemplate } from "@/lib/settings-api";
import { cn } from "@/lib/utils";

const KINDS: PrintTemplateKind[] = ["COMANDA", "CONTO"];

function Thumbnail({
  template,
  company,
}: {
  template: PrintTemplate;
  company: RestaurantSettings;
}) {
  const doc = useMemo(() => previewDoc(template, company), [template, company]);
  return (
    <div className="relative h-52 overflow-hidden rounded-lg bg-muted/60 pt-3">
      <ReceiptPreview doc={doc} paper={template.paperSize} fontSize={6} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-muted/90 to-transparent" />
    </div>
  );
}

function uniqueName(base: string, taken: string[]): string {
  if (!taken.includes(base)) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base} ${i}`;
    if (!taken.includes(candidate)) return candidate;
  }
}

export function PrintTemplatesLibrary({
  templates,
  printers,
  company,
  canManage,
  onChanged,
}: {
  templates: PrintTemplateRow[];
  printers: Printer[];
  company: RestaurantSettings;
  /** `manage_printers`; without it only the texts of the saved ones */
  canManage: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const t = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<PrintTemplate | null>(null);
  const names = templates.map((tpl) => tpl.name);

  // The built-in layout as the printers still on it actually print it (their
  // legacy header/footer/price options), so a duplicate starts from reality.
  const standards = useMemo(
    () => KINDS.map((k) => standardTemplate(k, printersUsing(printers, k, null)[0])),
    [printers],
  );
  const saved = useMemo(() => templates.map(templateFromRow), [templates]);

  function report(e: unknown) {
    const reason = templateProblem(e);
    if (reason === "name_taken") toast.error(t("printTemplates.nameTaken"));
    else if (reason === "in_use") toast.error(t("settingsPrint.templateInUse"));
    else toast.error(t("common.somethingWrong"));
  }

  async function create(template: PrintTemplate, name: string) {
    setBusy(true);
    try {
      const id = await createPrintTemplate({
        name,
        kind: template.kind,
        paper_size: template.paperSize,
        blocks: template.blocks,
        feed_lines: template.feedLines,
        cut: template.cut,
      });
      toast.success(t("printTemplates.created"));
      router.push(`/settings/print-templates/${id}`);
    } catch (e) {
      report(e);
      setBusy(false);
    }
  }

  function duplicate(template: PrintTemplate) {
    void create(template, uniqueName(t("printTemplates.copyOf", { name: template.name }), names));
  }

  async function remove(template: PrintTemplate) {
    if (!template.id) return;
    setBusy(true);
    try {
      await deletePrintTemplate(template.id);
      toast.success(t("printTemplates.deleted"));
    } catch (e) {
      report(e);
    }
    // even when refused: the list was out of date
    await onChanged();
    setBusy(false);
  }

  const card = (template: PrintTemplate) => {
    const builtIn = template.id === null;
    const users = printersUsing(printers, template.kind, template.id);
    const editable = canManage || textBlocksOf(template.blocks).length > 0;
    const userNames = users.map((p) => p.name).join(", ");
    return (
      <Card key={template.id ?? `std-${template.kind}`} className="flex flex-col overflow-hidden">
        <CardContent className="flex flex-1 flex-col gap-3 p-4">
          {builtIn || !editable ? (
            <Thumbnail template={template} company={company} />
          ) : (
            <Link href={`/settings/print-templates/${template.id}`} aria-label={template.name}>
              <Thumbnail template={template} company={company} />
            </Link>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 break-words font-medium">{template.name}</span>
            <Badge variant="secondary">
              {template.kind === "COMANDA"
                ? t("printTemplates.kindComanda")
                : t("printTemplates.kindConto")}
            </Badge>
            {builtIn && <Badge variant="outline">{t("printTemplates.builtIn")}</Badge>}
          </div>
          <p className="text-xs text-muted-foreground">
            {builtIn
              ? users.length > 0
                ? t("printTemplates.usedByStandard", { names: userNames })
                : t("printTemplates.builtInHint")
              : users.length > 0
                ? t("printTemplates.usedBy", { names: userNames })
                : t("printTemplates.unused")}
          </p>
          <div className="mt-auto flex flex-wrap gap-2">
            {!builtIn &&
              (editable ? (
                <Button asChild className="h-11">
                  <Link href={`/settings/print-templates/${template.id}`}>
                    <Pencil />{" "}
                    {t(canManage ? "printTemplates.edit" : "settingsPrint.editTexts")}
                  </Link>
                </Button>
              ) : (
                <p className="text-sm text-muted-foreground">{t("settingsPrint.cardNoTexts")}</p>
              ))}
            {canManage && (
              <Button
                variant="outline"
                className="h-11"
                disabled={busy}
                onClick={() => duplicate(template)}
              >
                <Copy /> {t("printTemplates.duplicate")}
              </Button>
            )}
            {canManage && !builtIn && (
              <Button
                variant="ghost"
                className="h-11 text-muted-foreground"
                disabled={busy || users.length > 0}
                title={users.length > 0 ? t("printTemplates.deleteInUse") : undefined}
                onClick={() => setDeleting(template)}
              >
                <Trash2 /> {t("printTemplates.delete")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          {t(canManage ? "settingsPrint.introManage" : "settingsPrint.introTexts")}
        </p>
        {canManage && (
          <Button className="h-11" onClick={() => setCreating(true)} disabled={busy}>
            <Plus /> {t("printTemplates.newTemplate")}
          </Button>
        )}
      </div>

      {canManage && <ReceiptDetails settings={company} onChanged={onChanged} />}

      {!canManage && saved.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
          {t("settingsPrint.noTemplates")}
        </p>
      )}

      {KINDS.map((kind) => {
        const shown = [...(canManage ? standards : []), ...saved].filter((s) => s.kind === kind);
        if (shown.length === 0) return null;
        return (
          <section key={kind} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">
              {t(
                kind === "COMANDA" ? "printTemplates.kindComanda" : "printTemplates.kindConto",
              )}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map(card)}</div>
          </section>
        );
      })}

      <ConfirmDeleteDialog
        open={deleting !== null}
        title={t("settingsPrint.deleteTemplateTitle", { name: deleting?.name ?? "" })}
        confirmLabel={t("settingsPrint.deleteNamed", { name: deleting?.name ?? "" })}
        busy={busy}
        onClose={() => setDeleting(null)}
        onConfirm={() => (deleting ? remove(deleting) : undefined)}
      >
        <p className="text-sm">{t("settingsPrint.deleteTemplateEffect")}</p>
      </ConfirmDeleteDialog>

      <NewTemplateDialog
        open={creating}
        busy={busy}
        taken={names}
        onClose={() => setCreating(false)}
        onCreate={(name, kind, fromStandard) =>
          create(
            fromStandard
              ? standards.find((s) => s.kind === kind)!
              : { ...standardTemplate(kind), blocks: [] },
            name,
          )
        }
      />
    </>
  );
}

function NewTemplateDialog({
  open,
  busy,
  taken,
  onClose,
  onCreate,
}: {
  open: boolean;
  busy: boolean;
  taken: string[];
  onClose: () => void;
  onCreate: (name: string, kind: PrintTemplateKind, fromStandard: boolean) => void;
}) {
  const t = useT();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<PrintTemplateKind>("COMANDA");
  const [fromStandard, setFromStandard] = useState(true);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return toast.error(t("printTemplates.nameRequired"));
    if (taken.includes(trimmed)) return toast.error(t("printTemplates.nameTaken"));
    onCreate(trimmed, kind, fromStandard);
  }

  const choice = (active: boolean) =>
    cn(
      "flex flex-1 flex-col items-start gap-0.5 rounded-lg border p-3 text-left text-sm transition-colors",
      active ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-accent",
    );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("printTemplates.newTemplate")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="grid gap-2">
            <Label htmlFor="tpl-name">{t("printTemplates.nameLabel")}</Label>
            <Input
              id="tpl-name"
              className="h-12"
              autoFocus
              value={name}
              placeholder={t("printTemplates.namePlaceholder")}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>{t("printTemplates.kindLabel")}</Label>
            <div className="flex gap-2">
              {KINDS.map((k) => (
                <button key={k} type="button" className={choice(kind === k)} onClick={() => setKind(k)}>
                  <span className="font-medium">
                    {k === "COMANDA" ? t("printTemplates.kindComanda") : t("printTemplates.kindConto")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {k === "COMANDA"
                      ? t("printTemplates.kindComandaHint")
                      : t("printTemplates.kindContoHint")}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-2">
            <Label>{t("printTemplates.startFrom")}</Label>
            <div className="flex gap-2">
              <button type="button" className={choice(fromStandard)} onClick={() => setFromStandard(true)}>
                {t("printTemplates.startStandard")}
              </button>
              <button type="button" className={choice(!fromStandard)} onClick={() => setFromStandard(false)}>
                {t("printTemplates.startEmpty")}
              </button>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" className="h-12" onClick={onClose} disabled={busy}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" className="h-12 px-6" disabled={busy}>
              {t("printTemplates.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
