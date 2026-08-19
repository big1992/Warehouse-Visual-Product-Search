import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { AuditFilters, AuditList } from "@/components/audit/audit-viewer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getAuditPage } from "@/lib/audit/data";
import { parseAuditQuery } from "@/lib/audit/schema";
import { getCurrentProfile } from "@/lib/auth/profile";

export default async function AuditPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const profile = await getCurrentProfile();
  if (!profile?.is_active || !["ADMIN", "WAREHOUSE_MANAGER"].includes(profile.role)) redirect("/access-denied");
  const query = parseAuditQuery(await searchParams);
  const page = await getAuditPage(query);
  const nextHref = page.hasNext && page.nextCursor ? buildHref(query, page.nextCursor.created_at, page.nextCursor.id) : null;
  return <div className="space-y-6">
    <div><Badge>Phase 8 · Immutable Audit</Badge><h1 className="mt-2 flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl"><ClipboardList className="size-7" /> Audit trail</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">อ่านอย่างเดียว · เรียงล่าสุดก่อน · เวลาแสดงตาม Asia/Bangkok · ใช้ cursor เพื่อไม่ข้ามหรือซ้ำเมื่อมี log ใหม่</p></div>
    <AuditFilters query={query} />
    <AuditList rows={page.rows} />
    <div className="flex flex-wrap justify-between gap-2">{query.beforeId ? <Button asChild variant="outline"><Link href={buildHref(query)}>กลับหน้าแรก</Link></Button> : <span />}{nextHref ? <Button asChild><Link href={nextHref}>หน้าถัดไป</Link></Button> : <p className="text-sm text-muted-foreground">สิ้นสุดรายการ</p>}</div>
  </div>;
}

function buildHref(query: ReturnType<typeof parseAuditQuery>, beforeCreatedAt?: string, beforeId?: string) {
  const params = new URLSearchParams();
  if (query.action) params.set("action", query.action);
  if (query.entityType) params.set("entity_type", query.entityType);
  if (beforeCreatedAt && beforeId) { params.set("before_created_at", beforeCreatedAt); params.set("before_id", beforeId); }
  const value = params.toString();
  return value ? `/audit?${value}` : "/audit";
}
