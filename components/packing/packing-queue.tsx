"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ArrowRight, CheckCircle2, LoaderCircle, PackageCheck, Play, UserRoundCheck } from "lucide-react";
import { acceptPackingTaskAction, assignPackingTaskAction } from "@/app/(protected)/packing/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Database, UserRole } from "@/lib/database.types";

type Row = Database["public"]["Functions"]["get_packing_queue"]["Returns"][number];
type Option = { id: string; label: string };
const labels = { PENDING: "รอรับงาน", ASSIGNED: "มอบหมายแล้ว", IN_PROGRESS: "กำลังแพ็ก", COMPLETED: "เสร็จแล้ว", CANCELLED: "ยกเลิก" } as const;

export function PackingQueue({ rows, role, packers }: { rows: Row[]; role: UserRole; packers: Option[] }) {
  if (!rows.length) return <Card><CardContent className="flex min-h-44 flex-col items-center justify-center gap-2 text-center text-muted-foreground"><PackageCheck className="size-8" /><p>ยังไม่มี Packing task ในคิวของคุณ</p></CardContent></Card>;
  return <div className="space-y-3">{rows.map((row) => <Card key={row.task_id}><CardContent className="grid gap-4 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
    <div><div className="flex flex-wrap items-center gap-2"><Badge variant={row.status === "IN_PROGRESS" ? "default" : "outline"}>{labels[row.status]}</Badge><span className="font-mono text-sm">{row.order_no}</span></div><p className="mt-2 text-sm text-muted-foreground">เสร็จ {row.completed_item_count}/{row.item_count} รายการ · สร้าง {new Date(row.created_at).toLocaleString("th-TH")}</p></div>
    <div className="flex flex-col gap-2 sm:min-w-64">{role === "PACKER" && (row.status === "PENDING" || row.status === "ASSIGNED") ? <AcceptForm taskId={row.task_id} /> : null}{(role === "ADMIN" || role === "WAREHOUSE_MANAGER") && (row.status === "PENDING" || row.status === "ASSIGNED") ? <AssignForm taskId={row.task_id} packers={packers} assignedTo={row.assigned_to} /> : null}<Button asChild variant="outline"><Link href={`/packing/${row.task_id}`}>{row.status === "COMPLETED" ? <CheckCircle2 /> : <ArrowRight />} รายละเอียด</Link></Button></div>
  </CardContent></Card>)}</div>;
}

function AcceptForm({ taskId }: { taskId: string }) {
  const [state, action, pending] = useActionState(acceptPackingTaskAction, {});
  return <form action={action} className="space-y-2"><input type="hidden" name="task_id" value={taskId} /><Input name="order_no" required autoComplete="off" placeholder="สแกนเลข Order" aria-label="สแกนเลข Order" className="h-11 font-mono" /><Button type="submit" className="h-11 w-full" disabled={pending}>{pending ? <LoaderCircle className="animate-spin" /> : <Play />} ตรวจ Order และเริ่มแพ็ก</Button>{state.error ? <Alert variant="destructive"><AlertDescription>{state.error}</AlertDescription></Alert> : null}</form>;
}

function AssignForm({ taskId, packers, assignedTo }: { taskId: string; packers: Option[]; assignedTo: string | null }) {
  const [state, action, pending] = useActionState(assignPackingTaskAction, {});
  return <form action={action} className="space-y-2"><input type="hidden" name="task_id" value={taskId} /><div className="flex gap-2"><select name="packer_id" aria-label="เลือก Packer" required defaultValue={assignedTo ?? ""} className="h-10 min-w-0 flex-1 rounded-lg border bg-background px-2 text-sm"><option value="">เลือก Packer</option>{packers.map((packer) => <option key={packer.id} value={packer.id}>{packer.label}</option>)}</select><Button type="submit" size="icon-lg" aria-label="มอบหมาย Packer" disabled={pending || !packers.length}>{pending ? <LoaderCircle className="animate-spin" /> : <UserRoundCheck />}</Button></div>{state.error || state.success ? <p className={`text-xs ${state.error ? "text-destructive" : "text-muted-foreground"}`}>{state.error ?? state.success}</p> : null}</form>;
}
