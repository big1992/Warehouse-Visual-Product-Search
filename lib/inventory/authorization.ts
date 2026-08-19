import type { UserRole } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

const INVENTORY_OPERATOR_ROLES: UserRole[] = ["ADMIN", "WAREHOUSE_MANAGER", "INVENTORY"];
const WAREHOUSE_MANAGER_ROLES: UserRole[] = ["ADMIN", "WAREHOUSE_MANAGER"];

async function requireRoles(roles: UserRole[], message: string) {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) return { error: "กรุณาเข้าสู่ระบบอีกครั้ง" } as const;
  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", userId).single();
  if (!profile?.is_active || !roles.includes(profile.role)) return { error: message } as const;
  return { supabase, userId } as const;
}

export function requireInventoryOperator() {
  return requireRoles(INVENTORY_OPERATOR_ROLES, "คุณไม่มีสิทธิ์ทำรายการสต็อก");
}

export function requireWarehouseManager() {
  return requireRoles(WAREHOUSE_MANAGER_ROLES, "คุณไม่มีสิทธิ์จัดการคลังสินค้า");
}

export function canMutateInventory(role: UserRole) {
  return INVENTORY_OPERATOR_ROLES.includes(role);
}

export function canManageWarehouses(role: UserRole) {
  return WAREHOUSE_MANAGER_ROLES.includes(role);
}
