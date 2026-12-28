"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { errorText } from "@/lib/settings/error-text";
import { ConfirmDeleteDialog } from "@/components/settings/shared/confirm-delete-dialog";
import { ListSearch } from "@/components/settings/shared/list-search";
import { SelectionBar } from "@/components/settings/shared/selection-bar";
import { TableBulkActions } from "@/components/settings/tables/bulk-actions";
import { CheckBox } from "@/components/settings/shared/check-box";
import { TablePanel, type TableDraft } from "@/components/settings/tables/table-panel";
import { reread, useRun } from "@/components/settings/shared/use-run";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  addTagToTables,
  createTable,
  createTableTag,
  deleteTable,
  deleteTableTag,
  removeTagFromTables,
  setTablesCapacity,
  setTableTags,
  tableHasOrders,
  updateTable,
  type TableWithTags,
} from "@/lib/settings-api";
import type { TableTag } from "@/lib/database.types";
import { toggleAllShown, toggleOne } from "@/lib/settings/list";
import {
  capacitiesOf,
  filterTables,
  tagsOnSelected,
  tagUsage,
} from "@/lib/settings/tables-list";
import { useT, type TFn } from "@/lib/i18n/use-translation";
import { cn } from "@/lib/utils";

interface TablesManagerProps {
  tables: TableWithTags[];
  tags: TableTag[];
  onChanged: () => Promise<void>;
}

export async function runAction(
  setBusy: (b: boolean) => void,
  action: () => Promise<void>,
  success: string,
  onChanged: () => Promise<void>,
  t: TFn,
) {
  setBusy(true);
  try {
    await action();
    toast.success(success);
    await reread(onChanged, t);
  } catch (e) {
    toast.error(errorText(e, t));
  } finally {
    setBusy(false);
  }
}

export function TablesManager({ tables, tags, onChanged }: TablesManagerProps) {
  const t = useT();
  const { busy, run } = useRun(onChanged);
  const [query, setQuery] = useState("");
  const [tagFilter, setTagFilter] = useState("all");
  const [seatsFilter, setSeatsFilter] = useState("all");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  /** A table's id, "new", or closed */
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TableWithTags | null>(null);
  const [checking, setChecking] = useState(false);

  const capacities = capacitiesOf(tables);
  // a filter whose tag or seats no longer exist shows everything again
  const tagId = tags.some((g) => g.id === tagFilter) ? tagFilter : null;
  const capacity = capacities.includes(Number(seatsFilter)) ? Number(seatsFilter) : null;
  const shown = filterTables(tables, { query, tagId, capacity });
  const shownIds = shown.map((x) => x.id);
  // deleted elsewhere: out of the selection
  const selected = new Set(tables.filter((x) => picked.has(x.id)).map((x) => x.id));
  const ids = Array.from(selected);
  const allShown = shownIds.length > 0 && shownIds.every((id) => selected.has(id));
  const current = tables.find((x) => x.id === editing) ?? null;
  const seatsLabel = (n: number) =>
    n === 1 ? t("settingsLists.seatsOne") : t("settingsLists.seatsMany", { count: n });

  async function save(draft: TableDraft) {
    const ok = current
      ? await run(async () => {
          await updateTable(current.id, { name: draft.name, capacity: draft.capacity });
          await setTableTags(current.id, draft.tagsBefore, draft.tagIds);
        }, t("tablesMgr.tableUpdated", { name: draft.name }))
      : await run(
          () => createTable(draft.name, draft.capacity, draft.tagIds),
          t("tablesMgr.tableAdded", { name: draft.name }),
        );
    if (ok) setEditing(null);
  }

  async function askDelete(table: TableWithTags) {
    // the database refuses it anyway: say so before asking
    setChecking(true);
    try {
      if (await tableHasOrders(table.id))
        toast.error(t("settingsUi.tableHasOrders", { name: table.name }));
      else setDeleting(table);
    } catch (e) {
      toast.error(errorText(e, t));
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-48 flex-1">
          <h2 className="text-lg font-semibold">{t("tablesMgr.tablesTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("settingsLists.tablesHelp")}</p>
        </div>
        <Button className="h-11" onClick={() => setEditing("new")}>
          <Plus className="mr-1 h-4 w-4" /> {t("tablesMgr.addTable")}
        </Button>
      </div>

      <ListSearch
        value={query}
        onChange={setQuery}
        placeholder={t("settingsLists.searchTables")}
        shown={shown.length}
        total={tables.length}
      >
        <Select value={tagId ?? "all"} onValueChange={setTagFilter}>
          <SelectTrigger className="h-11 w-auto gap-2" aria-label={t("settingsLists.filterTag")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="min-h-11">
              {t("settingsLists.allTags")}
            </SelectItem>
            {tags.map((tag) => (
              <SelectItem key={tag.id} value={tag.id} className="min-h-11">
                {tag.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={capacity === null ? "all" : String(capacity)} onValueChange={setSeatsFilter}>
          <SelectTrigger className="h-11 w-auto gap-2" aria-label={t("settingsLists.filterSeats")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="min-h-11">
              {t("settingsLists.allSeats")}
            </SelectItem>
            {capacities.map((n) => (
              <SelectItem key={n} value={String(n)} className="min-h-11">
                {seatsLabel(n)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </ListSearch>

      {shown.length === 0 ? (
        <p className="rounded-xl border px-4 py-8 text-center text-sm text-muted-foreground">
          {tables.length === 0 ? t("settingsLists.noTables") : t("settingsLists.noResults")}
        </p>
      ) : (
        <div className="rounded-xl border">
          <div className="flex items-center gap-2 border-b pl-1 pr-3 text-xs font-medium text-muted-foreground">
            <CheckBox
              label={t("settingsLists.selectAll")}
              checked={allShown}
              mixed={shownIds.some((id) => selected.has(id))}
              onChange={() => setPicked(toggleAllShown(selected, shownIds))}
            />
            <span className="w-20 shrink-0 sm:w-32">{t("settingsLists.colTable")}</span>
            <span className="w-12 shrink-0">{t("settingsLists.colSeats")}</span>
            <span className="min-w-0 flex-1">{t("settingsLists.colTags")}</span>
          </div>
          <ul className="divide-y">
            {shown.map((tbl) => (
              <li key={tbl.id} className="flex items-center gap-2 pl-1">
                <CheckBox
                  label={t("settingsLists.selectRow", { name: tbl.name })}
                  checked={selected.has(tbl.id)}
                  onChange={() => setPicked(toggleOne(selected, tbl.id))}
                />
                <button
                  type="button"
                  onClick={() => setEditing(tbl.id)}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1 pr-3 text-left text-sm hover:bg-accent"
                >
                  <span className="w-20 shrink-0 break-words font-semibold sm:w-32">{tbl.name}</span>
                  <span className="w-12 shrink-0 tabular-nums">{tbl.capacity}</span>
                  <span className="min-w-0 flex-1 break-words text-muted-foreground">
                    {tbl.table_tags.map((g) => g.name).join(", ") || "—"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <SelectionBar
        hidden={selected.size - shownIds.filter((id) => selected.has(id)).length}
        count={selected.size}
        onClear={() => setPicked(new Set())}
      >
        <TableBulkActions
          tags={tags}
          removable={tagsOnSelected(tables, selected)}
          busy={busy}
          onAddTag={(tag) =>
            void run(
              () => addTagToTables(tag.id, ids),
              t("settingsLists.tagAdded", { name: tag.name, count: ids.length }),
            )
          }
          onRemoveTag={(tag) =>
            void run(
              () => removeTagFromTables(tag.id, ids),
              t("settingsLists.tagRemoved", { name: tag.name, count: ids.length }),
            )
          }
          onSetSeats={(seats) =>
            run(
              () => setTablesCapacity(ids, seats),
              t("settingsLists.seatsSet", { count: ids.length }),
            )
          }
        />
      </SelectionBar>

      {(editing === "new" || current) && (
        <TablePanel
          key={editing}
          table={current}
          tags={tags}
          busy={busy || checking}
          onClose={() => setEditing(null)}
          onSave={(draft) => void save(draft)}
          onDelete={current ? () => void askDelete(current) : undefined}
        />
      )}
      <ConfirmDeleteDialog
        open={deleting !== null}
        title={t("settingsUi.deleteTableTitle", { name: deleting?.name ?? "" })}
        confirmLabel={t("tablesMgr.deleteTableAria", { name: deleting?.name ?? "" })}
        busy={busy}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const { id, name } = deleting;
          if (await run(() => deleteTable(id), t("tablesMgr.tableDeleted", { name })))
            setEditing(null);
        }}
      >
        <p className="text-sm">{t("settingsUi.deleteTableEffect")}</p>
      </ConfirmDeleteDialog>
    </section>
  );
}

export function TableRow({
  table,
  tags,
  busy,
  onSave,
  onToggleTag,
  onDelete,
}: {
  table: TableWithTags;
  tags: TableTag[];
  busy: boolean;
  onSave: (fields: { name?: string; capacity?: number }) => Promise<unknown>;
  onToggleTag: (tagId: string) => void;
  /** Omit to hide the delete button */
  onDelete?: () => Promise<void>;
}) {
  const t = useT();
  const [name, setName] = useState(table.name);
  const [capacity, setCapacity] = useState(String(table.capacity));

  useEffect(() => {
    setName(table.name);
    setCapacity(String(table.capacity));
  }, [table.name, table.capacity]);

  function commit() {
    const trimmed = name.trim();
    const parsed = parseInt(capacity, 10);
    if (!trimmed || !Number.isFinite(parsed) || parsed < 1) {
      setName(table.name);
      setCapacity(String(table.capacity));
      return;
    }
    if (trimmed === table.name && parsed === table.capacity) return;
    void onSave({ name: trimmed, capacity: parsed });
  }

  return (
    <div className="flex flex-wrap items-center gap-2 py-2">
      <Input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={commit}
        className="h-11 w-24 font-semibold"
        aria-label={t("tablesMgr.nameOfTable", { name: table.name })}
        disabled={busy}
      />
      <Input
        value={capacity}
        onChange={(e) => setCapacity(e.target.value)}
        onBlur={commit}
        type="number"
        min={1}
        inputMode="numeric"
        className="h-11 w-20"
        aria-label={t("tablesMgr.capacityOfTable", { name: table.name })}
        disabled={busy}
      />
      <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
        {tags.map((tag) => {
          const active = table.table_tags.some((g) => g.id === tag.id);
          return (
            <button
              key={tag.id}
              type="button"
              aria-pressed={active}
              disabled={busy}
              onClick={() => onToggleTag(tag.id)}
              className={cn(
                "min-h-11 rounded-full border px-3.5 text-sm transition-colors disabled:opacity-50",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent",
              )}
            >
              {tag.name}
            </button>
          );
        })}
      </div>
      {onDelete && (
        <Button
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0 text-muted-foreground"
          aria-label={t("tablesMgr.deleteTableAria", { name: table.name })}
          disabled={busy}
          onClick={() => void onDelete()}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

interface TagsManagerProps {
  tags: TableTag[];
  tables: TableWithTags[];
  onChanged: () => Promise<void>;
}

export function TagsManager({ tags, tables, onChanged }: TagsManagerProps) {
  const t = useT();
  const { busy, run } = useRun(onChanged);
  const [newTag, setNewTag] = useState("");
  const [deleting, setDeleting] = useState<TableTag | null>(null);
  const usage = tagUsage(tables);
  const deletingUses = deleting ? (usage.get(deleting.id) ?? 0) : 0;
  const tablesLabel = (n: number) =>
    n === 1 ? t("settingsLists.tagTablesOne") : t("settingsLists.tagTables", { count: n });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const name = newTag.trim();
    if (!name) return;
    if (await run(() => createTableTag(name), t("tablesMgr.tagCreated", { name })))
      setNewTag("");
  }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-semibold">{t("settingsLists.tabTags")}</h2>
        <p className="text-sm text-muted-foreground">{t("settingsLists.tagsHelp")}</p>
      </div>
      <form onSubmit={handleCreate} className="flex gap-2">
        <Input
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          placeholder={t("tablesMgr.newTagPlaceholder")}
          className="h-11"
          aria-label={t("tablesMgr.newTagAria")}
        />
        <Button type="submit" className="h-11 shrink-0" disabled={busy || !newTag.trim()}>
          <Plus className="mr-1 h-4 w-4" /> {t("settingsLists.createTag")}
        </Button>
      </form>
      {tags.length === 0 ? (
        <p className="rounded-xl border px-4 py-8 text-center text-sm text-muted-foreground">
          {t("tablesMgr.noTags")}
        </p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {tags.map((tag) => (
            <li key={tag.id} className="flex items-center gap-3 py-1 pl-4 pr-1">
              <span className="min-w-0 flex-1 break-words text-sm font-medium">{tag.name}</span>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                {tablesLabel(usage.get(tag.id) ?? 0)}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11 shrink-0 text-muted-foreground"
                aria-label={t("tablesMgr.deleteTagAria", { name: tag.name })}
                disabled={busy}
                onClick={() => setDeleting(tag)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDeleteDialog
        open={deleting !== null}
        title={t("settingsUi.deleteTagTitle", { name: deleting?.name ?? "" })}
        confirmLabel={t("tablesMgr.deleteTagAria", { name: deleting?.name ?? "" })}
        busy={busy}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          const { id, name } = deleting;
          await run(() => deleteTableTag(id), t("tablesMgr.tagDeleted", { name }));
        }}
      >
        <p className="text-sm">
          {deletingUses === 0
            ? t("settingsUi.deleteTagUnused")
            : deletingUses === 1
              ? t("settingsUi.deleteTagEffectOne")
              : t("settingsUi.deleteTagEffect", { count: deletingUses })}{" "}
          {t("settingsUi.deleteTagRequests")}
        </p>
      </ConfirmDeleteDialog>
    </section>
  );
}
