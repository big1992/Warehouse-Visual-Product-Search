import Link from "next/link";
import { ClipboardList, Filter, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuditRow } from "@/lib/audit/data";
import type { AuditQuery } from "@/lib/audit/schema";

const dateFormatter = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Bangkok" });
const actions = ["CREATE_PRODUCT", "UPDATE_PRODUCT", "RECEIVE", "TRANSFER", "ADJUST", "CREATE_PICKING_TASK", "ASSIGN_PICKING_TASK", "ACCEPT_PICKING_TASK", "PICK", "CREATE_PACKING_TASK", "ASSIGN_PACKING_TASK", "ACCEPT_PACKING_TASK", "PACK", "VISUAL_SEARCH_CONFIRM"];
const entities = ["PRODUCT", "INVENTORY", "PICKING_TASK", "PICKING_ITEM", "PACKING_TASK", "PACKING_ITEM", "VISUAL_SEARCH"];

export function AuditFilters({ query }: { query: AuditQuery }) {
  return <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Filter className="size-4" /> ตัวกรองแบบ exact match</CardTitle></CardHeader><CardContent><form method="get" action="/audit" className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
    <div className="space-y-2"><Label htmlFor="action">Action</Label><Input id="action" name="action" list="audit-actions" defaultValue={query.action ?? ""} maxLength={100} placeholder="เช่น PICK" /><datalist id="audit-actions">{actions.map((action) => <option key={action} value={action} />)}</datalist></div>
    <div className="space-y-2"><Label htmlFor="entity_type">Entity type</Label><Input id="entity_type" name="entity_type" list="audit-entities" defaultValue={query.entityType ?? ""} maxLength={100} placeholder="เช่น PICKING_ITEM" /><datalist id="audit-entities">{entities.map((entity) => <option key={entity} value={entity} />)}</datalist></div>
    <div className="flex gap-2"><Button type="submit"><Search /> กรอง</Button><Button asChild type="button" variant="outline"><Link href="/audit">ล้าง</Link></Button></div>
  </form></CardContent></Card>;
}

export function AuditList({ rows }: { rows: AuditRow[] }) {
  if (!rows.length) return <Card><CardContent className="flex min-h-52 flex-col items-center justify-center gap-2 text-center text-muted-foreground"><ClipboardList className="size-8" /><p>ไม่พบ Audit ตามตัวกรองนี้</p></CardContent></Card>;
  return <div className="space-y-3">{rows.map((row) => <Card key={row.id}><CardContent className="space-y-3 p-4">
    <div className="flex flex-wrap items-start justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><Badge>{row.action}</Badge><Badge variant="outline">{row.entity_type}</Badge></div><time className="text-xs text-muted-foreground" dateTime={row.created_at}>{dateFormatter.format(new Date(row.created_at))}</time></div>
    <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2"><p>Entity: <span className="font-mono text-foreground">{row.entity_id ?? "—"}</span></p><p>Actor: <span className="font-mono text-foreground">{row.user_id ?? "SYSTEM"}</span></p></div>
    {row.old_value || row.new_value || row.metadata ? <details className="rounded-lg border bg-muted/30 p-3"><summary className="cursor-pointer text-sm font-medium">รายละเอียดการเปลี่ยนแปลง</summary><div className="mt-3 grid gap-3 lg:grid-cols-3"><AuditJson label="ก่อน" value={row.old_value} /><AuditJson label="หลัง" value={row.new_value} /><AuditJson label="Metadata" value={row.metadata} /></div></details> : null}
  </CardContent></Card>)}</div>;
}

function AuditJson({ label, value }: { label: string; value: AuditRow["old_value"] }) {
  return <div className="min-w-0"><p className="mb-1 text-xs font-medium text-muted-foreground">{label}</p><pre className="max-h-56 overflow-auto whitespace-pre-wrap break-all rounded bg-background p-2 text-xs">{value ? JSON.stringify(value, null, 2) : "—"}</pre></div>;
}
