"use client";

import { useMemo, useRef, useState } from "react";
import type { PrintTemplateRow } from "@/lib/database.types";
import { templateFromRow, type PrintTemplate } from "@/lib/printing/template";
import { changedTexts, MAX_TEXT_LENGTH } from "@/lib/settings/print-templates";
import { TemplateSaveError } from "@/lib/settings/template-save";
import { savePrintTexts, updatePrintTemplate } from "@/lib/settings-api";

/** Why a template call was refused; null = any other failure */
export function templateProblem(e: unknown): TemplateSaveError["reason"] | null {
  return e instanceof TemplateSaveError ? e.reason : null;
}

/**
 * One draft for both views of a template. Seeded once from `row`: mount again
 * (new `key`) to start over from another version.
 *
 * Who manages the printers saves the whole template; who may only edit the
 * texts sends just those, through the route that refuses anything else. Both
 * send the `updated_at` they read and never adopt a newer one on a refusal, or
 * the next save would silently overwrite the other device's work.
 */
export function useTemplateDraft(row: PrintTemplateRow, canManage: boolean) {
  const [saved, setSaved] = useState<PrintTemplate>(() => templateFromRow(row));
  const [draft, setDraft] = useState<PrintTemplate>(saved);
  const [saving, setSaving] = useState(false);
  const updatedAt = useRef(row.updated_at);

  const savedJson = useMemo(() => JSON.stringify(saved), [saved]);
  const dirty = JSON.stringify(draft) !== savedJson;
  const texts = changedTexts(saved.blocks, draft.blocks);

  const problem: "name" | "too_long" | null = !draft.name.trim()
    ? "name"
    : Object.values(texts).some((text) => text.length > MAX_TEXT_LENGTH)
      ? "too_long"
      : null;

  /** Throws when it is not saved; the draft stays as it is */
  async function save() {
    setSaving(true);
    try {
      const next = { ...draft, name: draft.name.trim() };
      updatedAt.current = canManage
        ? await updatePrintTemplate(row.id, updatedAt.current, {
            name: next.name,
            paper_size: next.paperSize,
            blocks: next.blocks,
            feed_lines: next.feedLines,
            cut: next.cut,
          })
        : await savePrintTexts(row.id, updatedAt.current, texts);
      setSaved(next);
      // not `next` as it is: more may have been typed while saving
      setDraft((cur) => (cur.name === draft.name ? { ...cur, name: next.name } : cur));
    } finally {
      setSaving(false);
    }
  }

  return { draft, setDraft, dirty, saving, problem, save, discard: () => setDraft(saved) };
}
