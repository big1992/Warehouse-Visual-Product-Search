import type { UserRole } from "@/lib/database.types";

export const USER_ROLES = [
  "ADMIN", "WAREHOUSE_MANAGER", "INVENTORY", "PICKER", "PACKER", "VIEWER",
] as const satisfies readonly UserRole[];

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === "string" && USER_ROLES.includes(value as UserRole);
}

export function roleLabel(role: UserRole): string {
  return role.replaceAll("_", " ");
}
