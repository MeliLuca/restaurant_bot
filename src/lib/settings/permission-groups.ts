import type { Permission } from "@/lib/auth/permissions";

/**
 * The permissions by area: the one list behind the role panel and "Accesso
 * come". Every key of `PERMISSIONS` sits in exactly one area (see the test), so
 * a new permission cannot end up with no switch.
 */

export type AreaId = "floor" | "orders" | "menu" | "print" | "analytics" | "management";

export type PermissionArea = { id: AreaId; keys: Permission[] };

export const PERMISSION_AREAS: PermissionArea[] = [
  {
    id: "floor",
    keys: [
      "manage_tables",
      "manage_reservations",
      "plan_floor",
      "floor_alerts",
      "manage_floor",
    ],
  },
  {
    id: "orders",
    keys: ["take_orders", "view_takeaway", "checkout_orders", "override_price"],
  },
  {
    id: "menu",
    keys: ["manage_menu", "manage_availability", "manage_takeaway", "manage_qr_ordering"],
  },
  { id: "print", keys: ["manage_printers", "edit_print_texts"] },
  { id: "analytics", keys: ["view_stats", "use_ai"] },
  { id: "management", keys: ["manage_staff", "manage_modules"] },
];

/** What a role holds, area by area; areas with nothing are left out */
export function grantedByArea(permissions: string[]): PermissionArea[] {
  return PERMISSION_AREAS.map((area) => ({
    id: area.id,
    keys: area.keys.filter((k) => permissions.includes(k)),
  })).filter((area) => area.keys.length > 0);
}

export function togglePermission(permissions: string[], key: Permission): string[] {
  return permissions.includes(key)
    ? permissions.filter((p) => p !== key)
    : [...permissions, key];
}
