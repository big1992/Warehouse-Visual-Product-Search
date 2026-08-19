import { cache } from "react";
import { isUserRole } from "@/lib/auth/roles";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;
  if (claimsError || !userId) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name, role, is_active, created_at, updated_at")
    .eq("id", userId)
    .single();
  if (error || !data || !isUserRole(data.role)) return null;
  return data;
});
