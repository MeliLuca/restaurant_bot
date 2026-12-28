import type { Role } from "@/lib/database.types";
import { staffManagersRemain, type StaffMember } from "@/lib/staff-api";

/**
 * What can be done to one person without leaving nobody able to manage staff:
 * deactivate them, and which roles they can be moved to.
 */
export function keepsStaffManager(
  staff: StaffMember[],
  roles: Role[],
  userId: string,
): { deactivate: boolean; roleIds: string[] } {
  return {
    deactivate: staffManagersRemain(staff, roles, {
      kind: "user",
      userId,
      isActive: false,
    }),
    roleIds: roles
      .filter((r) =>
        staffManagersRemain(staff, roles, { kind: "user", userId, roleId: r.id }),
      )
      .map((r) => r.id),
  };
}
