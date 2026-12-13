import { describe, expect, it } from "vitest";
import { bookableSeats, loadLevel, monthLoad } from "./month-load";

type R = Parameters<typeof monthLoad>[0][number];
const r = (p: Partial<R>): R => ({
  reserved_at: new Date(2026, 11, 20, 20, 0).toISOString(),
  party_size: 4,
  status: "booked",
  table_ids: ["t1"],
  ...p,
});

describe("loadLevel", () => {
  it.each([
    [0, 0],
    [24.9, 0],
    [25, 1],
    [49, 1],
    [50, 2],
    [75, 3],
    [89.9, 3],
    [90, 4],
    [130, 4],
  ])("%d%% → level %d", (pct, level) => {
    expect(loadLevel(pct)).toBe(level);
  });
});

describe("bookableSeats", () => {
  it("counts tables of bookable rooms and tables with no room", () => {
    const maps = [
      { id: "m1", bookable: true },
      { id: "m2", bookable: false },
    ];
    const tables = [
      { capacity: 4, map_id: "m1" },
      { capacity: 10, map_id: "m2" },
      { capacity: 2, map_id: null },
    ];
    expect(bookableSeats(tables, maps)).toBe(6);
  });
});

describe("monthLoad", () => {
  it("sums covers of assigned bookings per day, with percentage and level", () => {
    const m = monthLoad(
      [
        r({ party_size: 30 }),
        r({ party_size: 20, reserved_at: new Date(2026, 11, 20, 13).toISOString() }),
        r({ party_size: 10, reserved_at: new Date(2026, 11, 21, 20).toISOString() }),
      ],
      100,
    );
    expect(m.get("2026-12-20")).toEqual({ covers: 50, pct: 50, level: 2 });
    expect(m.get("2026-12-21")).toEqual({ covers: 10, pct: 10, level: 0 });
  });

  it("leaves out unassigned, cancelled and no-show bookings; seated count", () => {
    const m = monthLoad(
      [
        r({ table_ids: [] }),
        r({ status: "cancelled" }),
        r({ status: "no_show" }),
        r({ status: "seated", party_size: 9 }),
      ],
      10,
    );
    expect(m.get("2026-12-20")).toEqual({ covers: 9, pct: 90, level: 4 });
  });

  it("no seats → 0% instead of dividing by zero", () => {
    expect(monthLoad([r({})], 0).get("2026-12-20")).toEqual({ covers: 4, pct: 0, level: 0 });
  });
});
