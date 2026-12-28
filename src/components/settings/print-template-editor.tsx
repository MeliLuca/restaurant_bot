"use client";

// One template, two views on the same draft: "Testi" (what the fixed wording
// says) and "Disposizione" (blocks, style, name, paper). One preview and one
// Salva for both, so going from one to the other loses nothing. Who may only
// edit the texts gets the first view alone. Nothing is written until Salva.

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ConflictDialog } from "@/components/settings/print/conflict-dialog";
import { Pills } from "@/components/settings/print/pills";
import {
  TemplateLayout,
  TemplateToolbar,
  type LayoutTab,
} from "@/components/settings/print/template-layout";
import { TemplatePreview, type Sample } from "@/components/settings/print/template-preview";
import { TemplateTexts } from "@/components/settings/print/template-texts";
import { templateProblem, useTemplateDraft } from "@/components/settings/print/use-template-draft";
import { SaveBar } from "@/components/settings/shared/save-bar";
import { useUnsavedGuard } from "@/components/settings/shared/use-unsaved-guard";
import type { Printer, PrintTemplateRow, RestaurantSettings } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import type { TemplateBlock } from "@/lib/printing/template";
import {
  editorView,
  MAX_TEXT_LENGTH,
  printersUsing,
  textBlocksOf,
  type EditorView,
} from "@/lib/settings/print-templates";
import { cn } from "@/lib/utils";

const LIST = "/settings/print-templates";

export function PrintTemplateEditor({
  row,
  printers,
  company,
  canManage,
  onReload,
}: {
  row: PrintTemplateRow;
  printers: Printer[];
  company: RestaurantSettings;
  /** `manage_printers`; without it only the texts can be seen and saved */
  canManage: boolean;
  /** Read the template again and start over from it, dropping the draft */
  onReload: () => Promise<unknown>;
}) {
  const t = useT();
  const router = useRouter();
  const requested = useSearchParams().get("view");
  const { draft, setDraft, dirty, saving, problem, save, discard } = useTemplateDraft(
    row,
    canManage,
  );
  const { dialog: leaveDialog } = useUnsavedGuard(dirty);
  const [conflict, setConflict] = useState<"changed" | "deleted" | null>(null);

  // Decided once: adding the first text block must not switch the view
  const [hadTexts] = useState(() => textBlocksOf(draft.blocks).length > 0);
  const view = editorView({ requested, canManage, hasTexts: hadTexts });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<string | null>(null);
  const [tab, setTab] = useState<LayoutTab>("blocks");
  const [sample, setSample] = useState<Sample>({ variant: "CONTO", service: "table" });

  const textBlocks = textBlocksOf(draft.blocks);
  const users = printersUsing(printers, row.kind, row.id);

  // The history API and not the router: same page, no trip to the server, and
  // the Back button goes to the other view instead of leaving with the draft
  function show(next: EditorView) {
    if (next !== view) window.history.pushState(null, "", `?view=${next}`);
  }

  function editText(id: string) {
    setSelectedId(id);
    setFocusRequest(id);
    show("texts");
  }

  function selectInLayout(id: string | null) {
    setSelectedId(id);
    if (id) setTab("props");
  }

  function selectLine(id: string) {
    if (view === "layout") selectInLayout(id);
    else if (textBlocks.some((b) => b.id === id)) editText(id);
    else toast.info(t("settingsPrint.notATextLine"));
  }

  const onFocused = useCallback(() => setFocusRequest(null), []);

  async function handleSave() {
    try {
      await save();
      toast.success(t(canManage ? "printTemplates.saved" : "settingsPrint.textsSaved"));
    } catch (e) {
      const reason = templateProblem(e);
      if (reason === "changed" || reason === "deleted") setConflict(reason);
      else if (reason === "name_taken") toast.error(t("printTemplates.nameTaken"));
      else toast.error(t("common.saveFailed"));
    }
  }

  return (
    <div className="flex w-full max-w-[1500px] flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href={LIST}
          className="flex min-h-11 items-center gap-2 rounded-md pr-3 text-sm font-medium hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden /> {t("settingsPrint.templatesTab")}
        </Link>
        <h1 className="min-w-0 break-words text-xl font-semibold">{draft.name.trim() || row.name}</h1>
        <Badge variant="secondary">
          {t(row.kind === "COMANDA" ? "printTemplates.kindComanda" : "printTemplates.kindConto")}
        </Badge>
        <span className="text-sm text-muted-foreground">
          {users.length > 0
            ? t("printTemplates.usedBy", { names: users.map((p) => p.name).join(", ") })
            : t("printTemplates.unused")}
        </span>
      </div>

      {canManage && (
        <Pills<EditorView>
          label={t("settingsPrint.views")}
          className="flex w-full self-start sm:w-auto sm:[&>button]:px-6"
          value={view}
          onChange={show}
          options={[
            { value: "texts", label: t("settingsPrint.viewTexts") },
            { value: "layout", label: t("settingsPrint.viewLayout") },
          ]}
        />
      )}

      {view === "layout" && (
        <TemplateToolbar
          template={draft}
          printers={printers}
          sample={sample}
          onChange={(patch) => setDraft((cur) => ({ ...cur, ...patch }))}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-col gap-4">
          {view === "texts" ? (
            <TemplateTexts
              blocks={textBlocks}
              canManage={canManage}
              selectedId={selectedId}
              focusRequest={focusRequest}
              onFocused={onFocused}
              onSelect={setSelectedId}
              onChange={(id, text) =>
                setDraft((cur) => ({
                  ...cur,
                  blocks: cur.blocks.map((b): TemplateBlock =>
                    b.id === id && b.type === "text" ? { ...b, text } : b,
                  ),
                }))
              }
            />
          ) : (
            <TemplateLayout
              template={draft}
              setTemplate={setDraft}
              selectedId={selectedId}
              onSelect={selectInLayout}
              tab={tab}
              onTab={setTab}
              onEditText={editText}
            />
          )}
        </div>
        <section
          aria-label={t("printTemplates.preview")}
          className={cn(
            "min-w-0 lg:sticky lg:top-4 lg:block lg:self-start",
            view === "layout" && tab !== "preview" && "hidden",
          )}
        >
          <TemplatePreview
            template={draft}
            company={company}
            sample={sample}
            onSample={setSample}
            selectedBlockId={selectedId}
            onSelectBlock={selectLine}
          />
        </section>
      </div>

      <SaveBar
        dirty={dirty}
        busy={saving}
        problem={
          problem === "name"
            ? t("printTemplates.nameRequired")
            : problem === "too_long"
              ? t("settingsPrint.textTooLong", { max: MAX_TEXT_LENGTH })
              : null
        }
        onDiscard={discard}
        onSave={() => void handleSave()}
      />

      {leaveDialog}
      <ConflictDialog
        reason={conflict}
        onStay={() => setConflict(null)}
        onReload={onReload}
        onLeave={() => router.push(LIST)}
      />
    </div>
  );
}
