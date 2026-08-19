import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type DashboardMetrics = Database["public"]["Functions"]["get_dashboard_metrics"]["Returns"][number];

export const getDashboardMetrics = cache(async (): Promise<DashboardMetrics> => {
  const supabase = await createClient();
  const result = await supabase.rpc("get_dashboard_metrics", { p_low_stock_threshold: 5 });
  if (result.error || !result.data[0]) throw new Error("โหลด Dashboard metrics ไม่สำเร็จ");
  return result.data[0];
});
