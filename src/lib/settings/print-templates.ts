import type { Printer, PrintTemplateKind } from "@/lib/database.types";
import type { TemplateBlock, TextBlock } from "@/lib/printing/template";

/** The two views of one template. The names are also the `?view=` in the address. */
export type EditorView = "texts" | "layout";

/** Generous for a footer note, small enough that a paste accident isn't a roll */
export const MAX_TEXT_LENGTH = 1000;

/** The printers using a template; `null` = still on the built-in standard one.
 *  A conto only ever prints on a CASSA. */
export function printersUsing(
  printers: Printer[],
  kind: PrintTemplateKind,
  templateId: string | null,
): Printer[] {
  return printers.filter((p) =>
    kind === "COMANDA"
      ? p.comanda_template_id === templateId
      : p.printer_type === "CASSA" && p.conto_template_id === templateId,
  );
}

export function textBlocksOf(blocks: TemplateBlock[]): TextBlock[] {
  return blocks.filter((b): b is TextBlock => b.type === "text");
}

/** Which view to show: the address decides, but the layout is only for who
 *  manages the printers. With nothing asked, Testi if there is any text. */
export function editorView(opts: {
  requested: string | null;
  canManage: boolean;
  hasTexts: boolean;
}): EditorView {
  if (!opts.canManage) return "texts";
  if (opts.requested === "texts" || opts.requested === "layout") return opts.requested;
  return opts.hasTexts ? "texts" : "layout";
}

/** Block id → new text, only for the texts that differ from the saved ones */
export function changedTexts(
  saved: TemplateBlock[],
  draft: TemplateBlock[],
): Record<string, string> {
  const before = new Map(textBlocksOf(saved).map((b) => [b.id, b.text]));
  return Object.fromEntries(
    textBlocksOf(draft)
      .filter((b) => before.has(b.id) && before.get(b.id) !== b.text)
      .map((b) => [b.id, b.text]),
  );
}

/** The stored blocks with some texts replaced and nothing else touched.
 *  Refuses any id that is not one of the template's own text blocks. */
export function replaceTexts(
  blocks: TemplateBlock[],
  texts: Record<string, string>,
): { ok: true; blocks: TemplateBlock[] } | { ok: false; reason: "foreign" | "too_long" } {
  const updates = new Map(Object.entries(texts));
  const known = new Set(textBlocksOf(blocks).map((b) => b.id));
  for (const [id, text] of Array.from(updates)) {
    if (!known.has(id)) return { ok: false, reason: "foreign" };
    if (text.length > MAX_TEXT_LENGTH) return { ok: false, reason: "too_long" };
  }
  return {
    ok: true,
    blocks: blocks.map((b) =>
      b.type === "text" && updates.has(b.id) ? { ...b, text: updates.get(b.id)! } : b,
    ),
  };
}
