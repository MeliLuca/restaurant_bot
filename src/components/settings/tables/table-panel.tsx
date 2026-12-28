"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { EditPanel } from "@/components/settings/shared/edit-panel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { TableTag } from "@/lib/database.types";
import { toggleOne } from "@/lib/settings/list";
import type { TableWithTags } from "@/lib/settings-api";
import { useT } from "@/lib/i18n/use-translation";

export type TableDraft = {
  name: string;
  capacity: number;
  /** As they were when the panel opened */
  tagsBefore: string[];
  tagIds: string[];
};

/** One table's name, seats, tags and delete; `table` null adds a new one */
export function TablePanel({
  table,
  tags,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  table: TableWithTags | null;
  tags: TableTag[];
  busy: boolean;
  onClose: () => void;
  onSave: (draft: TableDraft) => void;
  onDelete?: () => void;
}) {
  const t = useT();
  const [initial] = useState(() => ({
    name: table?.name ?? "",
    capacity: String(table?.capacity ?? 4),
    tagIds: new Set(table?.table_tags.map((g) => g.id)),
  }));
  const [name, setName] = useState(initial.name);
  const [capacity, setCapacity] = useState(initial.capacity);
  const [tagIds, setTagIds] = useState<Set<string>>(initial.tagIds);

  const seats = /^[1-9]\d{0,2}$/.test(capacity.trim()) ? Number(capacity) : null;
  const dirty =
    name !== initial.name ||
    capacity !== initial.capacity ||
    tagIds.size !== initial.tagIds.size ||
    Array.from(tagIds).some((id) => !initial.tagIds.has(id));

  return (
    <EditPanel
      title={table ? t("settingsLists.tableTitle", { name: table.name }) : t("settingsLists.newTable")}
      dirty={dirty}
      busy={busy}
      problem={
        !name.trim()
          ? t("settingsLists.typeName")
          : seats === null
            ? t("tablesMgr.capacityMin")
            : null
      }
      onClose={onClose}
      onSave={() => {
        if (seats === null) return;
        onSave({
          name: name.trim(),
          capacity: seats,
          tagsBefore: Array.from(initial.tagIds),
          // a tag deleted meanwhile on another device cannot be given any more
          tagIds: Array.from(tagIds).filter((id) => tags.some((g) => g.id === id)),
        });
      }}
      footer={
        onDelete && (
          <Button
            type="button"
            variant="ghost"
            className="h-11 text-destructive hover:text-destructive"
            disabled={busy}
            onClick={onDelete}
          >
            <Trash2 className="mr-2 h-4 w-4" />
            {t("tablesMgr.deleteTableAria", { name: table?.name ?? "" })}
          </Button>
        )
      }
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {t("settingsLists.name")}
        <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" className="h-11" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {t("settingsLists.seats")}
        <Input
          value={capacity}
          onChange={(e) => setCapacity(e.target.value)}
          inputMode="numeric"
          className="h-11 w-28"
        />
      </label>
      <fieldset className="flex flex-col">
        <legend className="mb-1 text-sm font-medium">{t("settingsLists.colTags")}</legend>
        {tags.length === 0 && (
          <p className="text-sm text-muted-foreground">{t("settingsLists.noTagsYet")}</p>
        )}
        {tags.map((tag) => (
          <label key={tag.id} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5 accent-primary"
              checked={tagIds.has(tag.id)}
              onChange={() => setTagIds((s) => toggleOne(s, tag.id))}
            />
            {tag.name}
          </label>
        ))}
      </fieldset>
    </EditPanel>
  );
}
