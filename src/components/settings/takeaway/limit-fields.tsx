"use client";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { windowChoices } from "@/lib/settings/takeaway-limits";
import { formatDuration } from "@/lib/takeaway/slots";
import { useT } from "@/lib/i18n/use-translation";

/** "How many, every how long": the two numbers of a limit */
export function LimitFields({
  pieces,
  window,
  savedWindow,
  slotMinutes,
  onPieces,
  onWindow,
}: {
  pieces: string;
  window: number;
  savedWindow: number;
  slotMinutes: number;
  onPieces: (v: string) => void;
  onWindow: (v: number) => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-3">
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {t("settingsLists.pieces")}
        <Input
          value={pieces}
          onChange={(e) => onPieces(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          className="h-11 w-32 tabular-nums"
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {t("settingsLists.window")}
        <Select value={String(window)} onValueChange={(v) => onWindow(Number(v))}>
          <SelectTrigger className="h-11 w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {windowChoices(slotMinutes, savedWindow).map((m) => (
              <SelectItem key={m} value={String(m)} className="min-h-11">
                {formatDuration(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    </div>
  );
}
