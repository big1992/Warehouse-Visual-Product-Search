import type { Database } from "@/lib/database.types";
import type { AuditQuery } from "@/lib/audit/schema";
import { createClient } from "@/lib/supabase/server";

export type AuditRow = Database["public"]["Functions"]["get_audit_page"]["Returns"][number];
export const AUDIT_PAGE_SIZE = 25;

export async function getAuditPage(query: AuditQuery) {
  const supabase = await createClient();
  const result = await supabase.rpc("get_audit_page", {
    p_limit: AUDIT_PAGE_SIZE + 1,
    p_before_created_at: query.beforeCreatedAt,
    p_before_id: query.beforeId,
    p_action: query.action,
    p_entity_type: query.entityType,
  });
  if (result.error) throw new Error("โหลด Audit trail ไม่สำเร็จ");
  const rows = result.data.slice(0, AUDIT_PAGE_SIZE);
  return { rows, hasNext: result.data.length > AUDIT_PAGE_SIZE, nextCursor: rows.at(-1) ?? null };
}
