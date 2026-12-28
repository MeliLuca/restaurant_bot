"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Pencil, Receipt } from "lucide-react";
import { errorText } from "@/lib/settings/error-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EditPanel } from "@/components/settings/shared/edit-panel";
import type { RestaurantSettings } from "@/lib/database.types";
import type { TranslationKey } from "@/lib/i18n/dictionaries";
import { useT } from "@/lib/i18n/use-translation";
import { rebaseDraft } from "@/lib/settings/draft";
import { updateRestaurantSettings } from "@/lib/settings-api";

const FIELDS = [
  { key: "business_name", labelKey: "printers.businessName", placeholder: "Trattoria da…" },
  { key: "address", labelKey: "printers.address", placeholder: "Via Roma 12, Milano" },
  { key: "vat_number", labelKey: "printers.vatNumber", placeholder: "IT01234567890" },
  { key: "phone", labelKey: "printers.phone", placeholder: "+39 …" },
  { key: "receipt_greeting", labelKey: "printers.greeting", placeholder: "Grazie e a presto!" },
  { key: "legal_footer", labelKey: "printers.legalFooter", placeholder: "Documento commerciale…" },
] as const satisfies readonly {
  key: keyof RestaurantSettings;
  labelKey: TranslationKey;
  placeholder: string;
}[];

type Draft = Record<(typeof FIELDS)[number]["key"], string>;

const toDraft = (s: RestaurantSettings) =>
  Object.fromEntries(FIELDS.map((f) => [f.key, s[f.key] ?? ""])) as Draft;

/** Link to this page with the panel already open */
export const RECEIPT_DETAILS_HREF = "/settings/print-templates?receipt=1";

/** The venue's details printed by {azienda}, {indirizzo}…: what is set now, and
 *  a side panel to change it. */
export function ReceiptDetails({
  settings,
  onChanged,
}: {
  settings: RestaurantSettings;
  onChanged: () => Promise<unknown>;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => toDraft(settings));
  const [busy, setBusy] = useState(false);

  // Read again after a change elsewhere in the page: keep what is being typed
  const stored = useRef(toDraft(settings));
  useEffect(() => {
    const before = stored.current;
    const after = toDraft(settings);
    stored.current = after;
    setDraft((d) => rebaseDraft(d, before, after));
  }, [settings]);

  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has("receipt")) return;
    setOpen(true);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const saved = toDraft(settings);
  const changed = FIELDS.filter((f) => draft[f.key] !== saved[f.key]);
  const summary = [saved.business_name, saved.address, saved.vat_number, saved.phone]
    .filter(Boolean)
    .join(" · ");

  function close() {
    setOpen(false);
    setDraft(saved);
  }

  async function save() {
    setBusy(true);
    try {
      // only what changed: another device may be editing the other fields
      await updateRestaurantSettings(
        Object.fromEntries(changed.map((f) => [f.key, draft[f.key]])),
      );
      await onChanged();
      toast.success(t("printers.receiptDetailsSaved"));
      setOpen(false);
    } catch (e) {
      toast.error(errorText(e, t, t("common.saveFailed")));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
      <Receipt className="h-5 w-5 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="font-semibold">{t("printers.receiptDetails")}</h2>
        <p className="text-sm text-muted-foreground">{t("settingsPrint.receiptIntro")}</p>
        <p className="break-words text-sm">{summary || t("settingsPrint.receiptEmpty")}</p>
      </div>
      <Button
        variant="outline"
        className="h-11"
        aria-label={t("settingsPrint.receiptEdit")}
        onClick={() => setOpen(true)}
      >
        <Pencil /> {t("common.edit")}
      </Button>

      <EditPanel
        open={open}
        title={t("printers.receiptDetails")}
        description={t("settingsPrint.receiptIntro")}
        dirty={changed.length > 0}
        busy={busy}
        onClose={close}
        onSave={() => void save()}
      >
        {FIELDS.map((f, i) => (
          <div key={f.key} className="grid gap-2">
            <Label htmlFor={`rs-${f.key}`}>{t(f.labelKey)}</Label>
            <Input
              id={`rs-${f.key}`}
              className="h-11"
              autoFocus={i === 0}
              value={draft[f.key]}
              placeholder={f.placeholder}
              onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
            />
          </div>
        ))}
      </EditPanel>
    </section>
  );
}
