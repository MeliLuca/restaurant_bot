"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { TableTag } from "@/lib/database.types";
import { useT } from "@/lib/i18n/use-translation";

/** What can be done to the selected tables, at once and without a panel */
export function TableBulkActions({
  tags,
  removable,
  busy,
  onAddTag,
  onRemoveTag,
  onSetSeats,
}: {
  tags: TableTag[];
  /** Tags found on the selection */
  removable: ReadonlySet<string>;
  busy: boolean;
  onAddTag: (tag: TableTag) => void;
  onRemoveTag: (tag: TableTag) => void;
  onSetSeats: (seats: number) => Promise<boolean>;
}) {
  const t = useT();
  const [seats, setSeats] = useState("");
  const valid = /^[1-9]\d{0,2}$/.test(seats);

  const tagMenu = (label: string, options: TableTag[], pick: (tag: TableTag) => void) => (
    // value stays empty: each choice is an action, not a setting
    <Select
      value=""
      disabled={busy || options.length === 0}
      onValueChange={(id) => {
        const tag = options.find((g) => g.id === id);
        if (tag) pick(tag);
      }}
    >
      <SelectTrigger className="h-11 w-auto gap-2" aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {options.map((tag) => (
          <SelectItem key={tag.id} value={tag.id} className="min-h-11">
            {tag.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <>
      {tagMenu(t("settingsLists.addTag"), tags, onAddTag)}
      {tagMenu(
        // disabled says why
        removable.size === 0 ? t("settingsLists.noTagsToRemove") : t("settingsLists.removeTag"),
        tags.filter((g) => removable.has(g.id)),
        onRemoveTag,
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (valid && !busy) void onSetSeats(Number(seats)).then((ok) => ok && setSeats(""));
        }}
      >
        <Input
          value={seats}
          onChange={(e) => setSeats(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          placeholder={t("settingsLists.seats")}
          aria-label={t("settingsLists.newSeats")}
          className="h-11 w-20"
        />
        <Button type="submit" variant="outline" className="h-11" disabled={busy || !valid}>
          {t("settingsLists.setSeats")}
        </Button>
      </form>
    </>
  );
}
