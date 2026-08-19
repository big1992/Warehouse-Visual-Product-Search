"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight, CheckCircle2, ClipboardCheck, LoaderCircle, Play, UserRoundCheck } from "lucide-react";
import { acceptPickingTaskAction, assignPickingTaskAction } from "@/app/(protected)/picking/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Database, UserRole } from "@/lib/database.types";

type Row = Database["public"]["Functions"]["get_picking_queue"]["Returns"][number];
type Option = { id: string; label: string };
const labels = { PENDING: "รอรับงาน", ASSIGNED: "มอบหมายแล้ว", IN_PROGRESS: "กำลังหยิบ", COMPLETED: "เสร็จแล้ว", CANCELLED: "ยกเลิก" } as const;

export function PickingQueue({ rows, role, pickers }: { rows: Row[]; role: UserRole; pickers: Option[] }) {
  if (!rows.length) return <Card><CardContent className="flex min-h-44 flex-col items-center justify-center gap-2 text-center text-muted-foreground"><ClipboardCheck className="size-8" /><p>ยังไม่มี Picking task ในคิวของคุณ</p></CardContent></Card>;
  return <div className="space-y-3">{rows.map((row) => <Card key={row.task_id}><CardContent className="grid gap-4 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
    <div><div className="flex flex-wrap items-center gap-2"><Badge variant={row.status === "IN_PROGRESS" ? "default" : "outline"}>{labels[row.status]}</Badge><span className="font-mono text-sm">{row.order_no}</span></div><p className="mt-2 text-sm text-muted-foreground">เสร็จ {row.completed_item_count}/{row.item_count} รายการ · สร้าง {new Date(row.created_at).toLocaleString("th-TH")}</p></div>
    <div className="flex flex-col gap-2 sm:min-w-52">{role === "PICKER" && (row.status === "PENDING" || row.status === "ASSIGNED") ? <AcceptButton taskId={row.task_id} /> : null}{(role === "ADMIN" || role === "WAREHOUSE_MANAGER") && (row.status === "PENDING" || row.status === "ASSIGNED") ? <AssignForm taskId={row.task_id} pickers={pickers} assignedTo={row.assigned_to} /> : null}<Button asChild variant="outline"><Link href={`/picking/${row.task_id}`}>{row.status === "COMPLETED" ? <CheckCircle2 /> : <ArrowRight />} รายละเอียด</Link></Button></div>
  </CardContent></Card>)}</div>;
}

function AcceptButton({ taskId }: { taskId: string }) {
  const [state, action, pending] = useActionState(acceptPickingTaskAction, {});
  return <form action={action} className="space-y-2"><input type="hidden" name="task_id" value={taskId} /><Button type="submit" className="h-10 w-full" disabled={pending}>{pending ? <LoaderCircle className="animate-spin" /> : <Play />} รับงานและเริ่มหยิบ</Button>{state.error ? <Alert variant="destructive"><AlertDescription>{state.error}</AlertDescription></Alert> : null}</form>;
}

function AssignForm({ taskId, pickers, assignedTo }: { taskId: string; pickers: Option[]; assignedTo: string | null }) {
  const [state, action, pending] = useActionState(assignPickingTaskAction, {});
  return <form action={action} className="space-y-2"><input type="hidden" name="task_id" value={taskId} /><div className="flex gap-2"><select name="picker_id" aria-label="เลือก Picker" required defaultValue={assignedTo ?? ""} className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-2 text-sm"><option value="">เลือก Picker</option>{pickers.map((picker) => <option key={picker.id} value={picker.id}>{picker.label}</option>)}</select><Button type="submit" size="icon-lg" aria-label="มอบหมาย Picker" disabled={pending || !pickers.length}>{pending ? <LoaderCircle className="animate-spin" /> : <UserRoundCheck />}</Button></div>{state.error || state.success ? <p className={`text-xs ${state.error ? "text-destructive" : "text-muted-foreground"}`}>{state.error ?? state.success}</p> : null}</form>;
}
