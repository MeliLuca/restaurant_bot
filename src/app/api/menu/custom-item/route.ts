// POST /api/menu/custom-item — the category's "Fuori menù" placeholder,
// created on first use. Body: { categoryId }. Same as /api/ai/order/custom-item
// but NOT behind the AI module guard: the "su misura" suggestion in the menu
// search works with the module off.

import { NextResponse } from "next/server";
import { ensureCustomItem } from "@/lib/ai/order/placeholder";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const categoryId =
    body && typeof body === "object" ? (body as Record<string, unknown>).categoryId : undefined;
  if (typeof categoryId !== "string" || !/^[0-9a-f-]{36}$/i.test(categoryId)) {
    return fail("categoryId is required", 400);
  }
  try {
    const item = await ensureCustomItem(categoryId);
    if (!item) return fail("Category not found", 404);
    return NextResponse.json(item);
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Request failed", 500);
  }
}
