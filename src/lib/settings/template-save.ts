import type { SupabaseClient } from "@supabase/supabase-js";
import { DbError } from "@/lib/db-error";
import type { Database } from "@/lib/database.types";

/** `changed` / `deleted`: by another device, after this one read the template */
export type TemplateSaveProblem = "changed" | "deleted" | "name_taken";

export type TemplateWrite =
  | { ok: true; updatedAt: string }
  | { ok: false; reason: TemplateSaveProblem };

/** Thrown by the template calls of `settings-api`; the screen has the words */
export class TemplateSaveError extends Error {
  constructor(public readonly reason: TemplateSaveProblem | "in_use") {
    super(`Print template not saved: ${reason}`);
  }
}

type Fields = Database["public"]["Tables"]["print_templates"]["Update"];

/**
 * Save a template only if it is still the one that was read. The check is part
 * of the UPDATE itself, so two devices saving at the same moment cannot both
 * win: the second finds no row.
 *
 * `expected` is `updated_at` exactly as the database returned it. Never pass it
 * through a JS Date: Postgres keeps microseconds, Date drops them, and nothing
 * would ever match.
 */
export async function writeTemplate(
  sb: SupabaseClient<Database>,
  id: string,
  expected: string,
  fields: Fields,
): Promise<TemplateWrite> {
  const table = () => sb.from("print_templates");
  const { data, error } = await table()
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("updated_at", expected)
    .select("updated_at");
  if (error?.code === "23505") return { ok: false, reason: "name_taken" };
  if (error) throw new DbError(error);
  if (data.length > 0) return { ok: true, updatedAt: data[0].updated_at };

  // Nothing was written. This second read only tells the user why.
  const { data: left, error: readError } = await table()
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (readError) throw new DbError(readError);
  return { ok: false, reason: left ? "changed" : "deleted" };
}
