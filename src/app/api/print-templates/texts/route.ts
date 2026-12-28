// POST /api/print-templates/texts — the save path of who may only edit the
// texts. It can only replace the `text` of existing static text blocks: the
// stored blocks are re-read here and every other field (order, formatting,
// visibility, labels, placeholders in rows) is kept exactly as stored, whatever
// the body says. Anything that isn't a known text block of this template is
// refused, so this route can never change a template's layout.
// Body: { templateId: string, updatedAt: string, texts: { [blockId]: string } }
// `updatedAt` is the template's `updated_at` as it was read: if the template
// has changed since, nothing is written (409 `changed`, 404 `deleted`).

import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase/client";
import { normalizeBlocks } from "@/lib/printing/template";
import { MAX_TEXT_LENGTH, replaceTexts } from "@/lib/settings/print-templates";
import { writeTemplate, type TemplateSaveProblem } from "@/lib/settings/template-save";

function refused(reason: TemplateSaveProblem) {
  return NextResponse.json(
    { error: `Template ${reason}`, reason },
    { status: reason === "deleted" ? 404 : 409 },
  );
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const templateId: unknown = body?.templateId;
  const updatedAt: unknown = body?.updatedAt;
  const texts: unknown = body?.texts;
  if (
    typeof templateId !== "string" ||
    typeof updatedAt !== "string" ||
    !texts ||
    typeof texts !== "object" ||
    Array.isArray(texts) ||
    !Object.values(texts).every((v) => typeof v === "string")
  ) {
    return NextResponse.json(
      { error: "templateId, updatedAt and texts (block id → string) are required" },
      { status: 400 },
    );
  }

  try {
    const sb = getSupabase();
    const { data: row, error } = await sb
      .from("print_templates")
      .select("*")
      .eq("id", templateId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!row) return refused("deleted");
    // before looking at the texts: a block removed meanwhile is a conflict, not
    // a bad request
    if (row.updated_at !== updatedAt) return refused("changed");

    const next = replaceTexts(
      normalizeBlocks(row.blocks, row.kind),
      texts as Record<string, string>,
    );
    if (!next.ok) {
      return NextResponse.json(
        {
          error:
            next.reason === "foreign"
              ? "Only the template's text blocks can be edited here"
              : `Texts are limited to ${MAX_TEXT_LENGTH} characters`,
        },
        { status: 400 },
      );
    }

    const saved = await writeTemplate(sb, templateId, updatedAt, { blocks: next.blocks });
    if (!saved.ok) return refused(saved.reason);
    return NextResponse.json({ updatedAt: saved.updatedAt });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not save the texts";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
