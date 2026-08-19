import type { UserRole } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

const PRODUCT_MANAGER_ROLES: UserRole[] = ["ADMIN", "WAREHOUSE_MANAGER"];

export async function requireProductManager() {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) return { error: "กรุณาเข้าสู่ระบบอีกครั้ง" } as const;

  const { data: profile } = await supabase.from("profiles").select("role, is_active").eq("id", userId).single();
  if (!profile?.is_active || !PRODUCT_MANAGER_ROLES.includes(profile.role)) {
    return { error: "คุณไม่มีสิทธิ์จัดการสินค้า" } as const;
  }
  return { supabase, userId } as const;
}

export function canManageProducts(role: UserRole) {
  return PRODUCT_MANAGER_ROLES.includes(role);
}
