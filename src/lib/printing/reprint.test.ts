import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/client", () => ({ getSupabase: () => ({}) }));

describe("reprint banner (2026-12-18)", () => {
  it("banner bytes contain RISTAMPA and no cut", async () => {
    const { reprintBanner } = await import("./reprint");
    const s = reprintBanner().toString("latin1");
    expect(s).toContain("RISTAMPA");
    expect(s).not.toContain("\x1dV");
  });

  it("withReprintBanner keeps the original bytes at the end", async () => {
    const { reprintBanner, withReprintBanner } = await import("./reprint");
    const out = withReprintBanner(Buffer.from([1, 2, 3]));
    expect(Array.from(out.subarray(-3))).toEqual([1, 2, 3]);
    expect(out.subarray(0, reprintBanner().length).equals(reprintBanner())).toBe(true);
  });
});
