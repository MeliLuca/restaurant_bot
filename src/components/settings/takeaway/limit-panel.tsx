"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { EditPanel } from "@/components/settings/tables/edit-panel";
import { LimitFields } from "@/components/settings/takeaway/limit-fields";
import { Button } from "@/components/ui/button";
import type { TakeawayCategoryLimit } from "@/lib/database.types";
import { parsePieces } from "@/lib/settings/takeaway-limits";
import { useT } from "@/lib/i18n/use-translation";

export function LimitPanel({
  name,
  limit,
  slotMinutes,
  busy,
  onClose,
  onSave,
  onRemove,
}: {
  name: string;
  limit: TakeawayCategoryLimit;
  slotMinutes: number;
  busy: boolean;
  onClose: () => void;
  onSave: (pieces: number, window: number) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const [initial] = useState(limit);
  const [pieces, setPieces] = useState(String(initial.max_items));
  const [window, setWindow] = useState(initial.window_minutes);
  const max = parsePieces(pieces);

  return (
    <EditPanel
      title={t("settingsLists.limitTitle", { name })}
      dirty={pieces !== String(initial.max_items) || window !== initial.window_minutes}
      busy={busy}
      problem={max === null ? t("settingsLists.typePieces") : null}
      onClose={onClose}
      onSave={() => {
        if (max !== null) onSave(max, window);
      }}
      footer={
        <Button
          type="button"
          variant="ghost"
          className="h-11 text-destructive hover:text-destructive"
          disabled={busy}
          onClick={onRemove}
        >
          <Trash2 className="mr-2 h-4 w-4" />
          {t("settingsLists.removeLimit")}
        </Button>
      }
    >
      <LimitFields
        pieces={pieces}
        window={window}
        savedWindow={initial.window_minutes}
        slotMinutes={slotMinutes}
        onPieces={setPieces}
        onWindow={setWindow}
      />
    </EditPanel>
  );
}
