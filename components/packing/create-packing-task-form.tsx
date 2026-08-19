"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CirclePlus, LoaderCircle } from "lucide-react";
import { createPackingTaskAction } from "@/app/(protected)/packing/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";

type Option = { id: string; label: string };

export function CreatePackingTaskForm({ orders, packers }: { orders: Option[]; packers: Option[] }) {
  const [state, action, pending] = useActionState(createPackingTaskAction, {});
  const [requestId] = useState(() => crypto.randomUUID());
  return <Card>
    <CardHeader><CardTitle className="flex items-center gap-2"><CirclePlus className="size-5" /> สร้าง Packing task</CardTitle></CardHeader>
    <CardContent><form action={action} className="space-y-5">
      <input type="hidden" name="request_id" value={requestId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="order_id">Order ที่หยิบครบแล้ว</Label><select id="order_id" name="order_id" required className="h-11 w-full rounded-lg border bg-background px-3 text-sm"><option value="">เลือก Order (PICKED)</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.label}</option>)}</select></div>
        <div className="space-y-2"><Label htmlFor="assigned_to">มอบหมาย Packer (ไม่บังคับ)</Label><select id="assigned_to" name="assigned_to" className="h-11 w-full rounded-lg border bg-background px-3 text-sm"><option value="">รอ Packer รับจากคิว</option>{packers.map((packer) => <option key={packer.id} value={packer.id}>{packer.label}</option>)}</select></div>
      </div>
      {!orders.length ? <p className="text-sm text-muted-foreground">ยังไม่มี Order สถานะ PICKED ที่พร้อมสร้างงาน</p> : null}
      {state.error || state.success ? <Alert variant={state.error ? "destructive" : "default"}><AlertTitle>{state.error ? "สร้าง Task ไม่สำเร็จ" : "สร้างแล้ว"}</AlertTitle><AlertDescription>{state.error ?? state.success}{state.taskId ? <> · <Link className="underline" href={`/packing/${state.taskId}`}>เปิด Task</Link></> : null}</AlertDescription></Alert> : null}
      <Button type="submit" className="h-11 w-full sm:w-auto" disabled={pending || !orders.length}>{pending ? <LoaderCircle className="animate-spin" /> : <CirclePlus />} สร้าง Packing task</Button>
    </form></CardContent>
  </Card>;
}
