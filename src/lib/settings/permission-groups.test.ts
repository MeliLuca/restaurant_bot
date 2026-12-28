import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@/lib/auth/permissions";
import { grantedByArea, PERMISSION_AREAS, togglePermission } from "./permission-groups";

const listed = PERMISSION_AREAS.flatMap((a) => a.keys);

describe("permission areas", () => {
  it("puts every permission in exactly one area", () => {
    for (const { key } of PERMISSIONS) {
      expect(listed.filter((k) => k === key)).toEqual([key]);
    }
    expect(listed).toHaveLength(PERMISSIONS.length);
  });

  it("keeps the areas in the order of the spec", () => {
    expect(PERMISSION_AREAS.map((a) => a.id)).toEqual([
      "floor",
      "orders",
      "menu",
      "print",
      "analytics",
      "management",
    ]);
  });
});

describe("grantedByArea", () => {
  it("lists only the areas with something granted, keys in area order", () => {
    expect(grantedByArea(["manage_staff", "manage_floor", "manage_tables"])).toEqual([
      { id: "floor", keys: ["manage_tables", "manage_floor"] },
      { id: "management", keys: ["manage_staff"] },
    ]);
  });

  it("ignores a key the app no longer knows", () => {
    expect(grantedByArea(["old_key"])).toEqual([]);
  });
});

describe("togglePermission", () => {
  it("adds a missing key and removes a granted one", () => {
    expect(togglePermission(["take_orders"], "view_stats")).toEqual([
      "take_orders",
      "view_stats",
    ]);
    expect(togglePermission(["take_orders", "view_stats"], "take_orders")).toEqual([
      "view_stats",
    ]);
  });

  it("keeps stored keys the app does not know", () => {
    expect(togglePermission(["old_key"], "use_ai")).toEqual(["old_key", "use_ai"]);
  });
});
