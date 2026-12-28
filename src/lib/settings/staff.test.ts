import { describe, expect, it } from "vitest";
import type { Role } from "@/lib/database.types";
import type { StaffMember } from "@/lib/staff-api";
import { keepsStaffManager } from "./staff";

const roles = [
  { id: "admin", name: "Admin", permissions: ["manage_staff", "take_orders"] },
  { id: "server", name: "Server", permissions: ["take_orders"] },
] as Role[];

const person = (id: string, role_id: string, is_active = true) =>
  ({ id, role_id, is_active }) as StaffMember;

const alone = [person("ava", "admin"), person("sam", "server")];
const two = [person("ava", "admin"), person("bo", "admin")];

describe("keepsStaffManager", () => {
  it("blocks what would leave nobody to manage staff", () => {
    expect(keepsStaffManager(alone, roles, "ava")).toEqual({
      deactivate: false,
      roleIds: ["admin"],
    });
  });

  it("allows it when somebody else still can", () => {
    expect(keepsStaffManager(two, roles, "ava")).toEqual({
      deactivate: true,
      roleIds: ["admin", "server"],
    });
  });

  it("does not block people who never managed staff", () => {
    expect(keepsStaffManager(alone, roles, "sam")).toEqual({
      deactivate: true,
      roleIds: ["admin", "server"],
    });
  });
});

