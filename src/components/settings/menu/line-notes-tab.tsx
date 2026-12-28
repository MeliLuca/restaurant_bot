"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, Plus, Trash2 } from "lucide-react";
import { errorText } from "@/lib/settings/error-text";
import { ConfirmDeleteDialog } from "@/components/settings/shared/confirm-delete-dialog";
import { useRun } from "@/components/settings/shared/use-run";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { Category, LineNote } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";
import {
  createLineNote,
  deleteLineNote,
  fetchLineNotes,
  setLineNoteCategories,
  type LineNoteWithCategories,
} from "@/lib/settings-api";
import { cn } from "@/lib/utils";

/**
 * Note rapide: the free kitchen instructions ("Ben cotta", "Prima") offered as
 * one-tap buttons in the POS line editor. Owns its own list rather than riding
 * the page's refresh — nothing else on this page reads it.
 */
export function LineNotesTab({ categories }: { categories: Category[] }) {
  const t = useT();
  // null until the first read, or the list would claim to be empty
  const [notes, setNotes] = useState<LineNoteWithCategories[] | null>(null);
  // the note open in the side panel
  const [openId, setOpenId] = useState<string | null>(null);
  const openNote = notes?.find((n) => n.id === openId) ?? null;
  const [newNote, setNewNote] = useState("");
  const [deleting, setDeleting] = useState<LineNote | null>(null);
  const [toggling, setToggling] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // the side panel lists categories A→Z, not in menu order
  const sortedCategories = useMemo(
    () =>
      [...categories].sort((a, b) =>
        a.name.localeCompare(b.name, "it", { sensitivity: "base" }),
      ),
    [categories],
  );
  const categoryName = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  function categoriesLabel(n: LineNoteWithCategories): string {
    const names = n.category_ids
      .map((id) => categoryName.get(id))
      .filter((x): x is string => !!x)
      .sort((a, b) => a.localeCompare(b, "it", { sensitivity: "base" }));
    return names.length === 0 ? t("menu.lineNoteAllCategories") : names.join(", ");
  }

  async function toggleCategory(n: LineNoteWithCategories, categoryId: string) {
    const next = n.category_ids.includes(categoryId)
      ? n.category_ids.filter((id) => id !== categoryId)
      : [...n.category_ids, categoryId];
    setToggling(true);
    try {
      await setLineNoteCategories(n.id, next);
      setNotes(
        (ns) => ns?.map((x) => (x.id === n.id ? { ...x, category_ids: next } : x)) ?? null,
      );
      toast.success(t("settingsAdmin.noteUpdated", { name: n.name }));
    } catch (e) {
      toast.error(errorText(e, t));
    } finally {
      setToggling(false);
    }
  }

  const load = useCallback(async () => {
    setFailed(null);
    try {
      setNotes(await fetchLineNotes());
    } catch (e) {
      setFailed(errorText(e, t));
    }
  }, [t]);
  useEffect(() => {
    void load();
  }, [load]);

  const { busy: running, run } = useRun(async () => setNotes(await fetchLineNotes()));
  const busy = running || toggling;

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const name = newNote.trim();
    if (!name) return;
    // picked notes are stored comma-joined on the line, so a comma would
    // split one note into two on the comanda
    if (name.includes(",")) {
      toast.error(t("menu.lineNoteNoComma"));
      return;
    }
    if (await run(() => createLineNote(name), t("menu.lineNoteAdded", { name })))
      setNewNote("");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{t("menu.lineNotesTitle")}</CardTitle>
        <CardDescription>{t("settingsAdmin.notesIntro")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form onSubmit={handleAdd} className="flex flex-wrap gap-2">
          <Input
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder={t("menu.newLineNotePlaceholder")}
            className="h-11 w-full min-w-0 sm:w-auto sm:flex-1"
            aria-label={t("menu.newLineNoteAria")}
          />
          <Button type="submit" className="ml-auto h-11 sm:ml-0" disabled={busy || !newNote.trim()}>
            <Plus className="mr-1 h-4 w-4" /> {t("common.add")}
          </Button>
        </form>
        {notes === null && failed ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
            <span className="text-destructive">{failed}</span>
            <Button variant="outline" className="h-11" onClick={() => void load()}>
              {t("common.retry")}
            </Button>
          </div>
        ) : notes === null ? (
          <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : notes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("menu.noLineNotesYet")}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {notes.map((n) => (
              <button
                key={n.id}
                type="button"
                title={categoriesLabel(n)}
                aria-label={t("menu.lineNoteCategoriesAria", { name: n.name })}
                onClick={() => setOpenId(n.id)}
                className={cn(
                  "flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  openId === n.id && "border-primary bg-primary/10",
                )}
              >
                {n.name}
                {n.category_ids.length > 0 && (
                  // limited to some categories: a count, never the list
                  <span className="rounded-full bg-primary px-1.5 text-xs font-medium text-primary-foreground">
                    {n.category_ids.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
        <p className="text-xs text-muted-foreground">{t("menu.lineNotesHelp")}</p>
      </CardContent>
      <Sheet open={openNote !== null} onOpenChange={(o) => !o && setOpenId(null)}>
        <SheetContent side="right">
          {openNote && (
            <div className="flex h-full flex-col gap-3 px-5 pb-5">
              <SheetTitle className="break-words pr-6 text-lg font-semibold">
                {t("menu.lineNoteCategoriesTitle", { name: openNote.name })}
              </SheetTitle>
              <p className="text-sm text-muted-foreground">
                {t("menu.lineNoteCategoriesHint")}
              </p>
              <p className="text-sm">
                <span className="font-medium">{categoriesLabel(openNote)}</span>
              </p>
              <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
                {sortedCategories.map((c) => {
                  const on = openNote.category_ids.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => !busy && void toggleCategory(openNote, c.id)}
                      className={cn(
                        "flex min-h-11 shrink-0 items-center justify-between rounded-md border px-3 text-left text-sm",
                        on && "border-primary bg-primary/10 font-medium",
                      )}
                    >
                      {c.name}
                      {on && <Check className="h-4 w-4 text-primary" />}
                    </button>
                  );
                })}
              </div>
              <Button
                variant="outline"
                className="h-11 shrink-0 text-destructive"
                disabled={busy}
                onClick={() => setDeleting(openNote)}
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                {t("menu.deleteLineNoteAria", { name: openNote.name })}
              </Button>
            </div>
          )}
        </SheetContent>
      </Sheet>
      <ConfirmDeleteDialog
        open={deleting !== null}
        title={t("menu.confirmDeleteTitle", { name: deleting?.name ?? "" })}
        confirmLabel={t("menu.deleteLineNoteAria", { name: deleting?.name ?? "" })}
        busy={busy}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const n = deleting;
          await run(() => deleteLineNote(n.id), t("menu.nameDeleted", { name: n.name }));
        }}
      />
    </Card>
  );
}
