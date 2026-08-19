"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Check, CircleAlert, LoaderCircle, PackageCheck, ScanBarcode, ScanSearch } from "lucide-react";
import { confirmPackItemAction } from "@/app/(protected)/packing/actions";
import { ProductImage } from "@/components/product/product-image";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PackingTaskView } from "@/lib/packing/data";

export function PackingTaskPanel({ view }: { view: PackingTaskView }) {
  const current = view.items.find((item) => !item.completed_at);
  if (view.task.status === "COMPLETED" || !current) return <div className="space-y-4"><Alert><Check /><AlertTitle>Packing เสร็จสมบูรณ์</AlertTitle><AlertDescription>แพ็กครบ {view.items.length} รายการ เปลี่ยน Order เป็น PACKED และบันทึก Audit แล้ว</AlertDescription></Alert><ItemHistory items={view.items} /><Button asChild variant="outline"><Link href="/packing">กลับคิว Packing</Link></Button></div>;
  if (view.task.status !== "IN_PROGRESS") return <Alert><CircleAlert /><AlertTitle>Task ยังไม่เริ่ม</AlertTitle><AlertDescription>Packer ต้องสแกนเลข Order และกดเริ่มงานจากหน้าคิวก่อน</AlertDescription></Alert>;
  const completed = view.items.filter((item) => item.completed_at).length;
  return <div className="space-y-5">
    <div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">รายการ {completed + 1} จาก {view.items.length}</p><div className="mt-1 h-2 w-48 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${(completed / view.items.length) * 100}%` }} /></div></div><Badge>{view.task.status}</Badge></div>
    <PackItemForm key={current.id} item={current} />
    {completed ? <div><h2 className="mb-3 font-semibold">แพ็กแล้ว</h2><ItemHistory items={view.items.filter((item) => item.completed_at)} /></div> : null}
  </div>;
}

function PackItemForm({ item }: { item: PackingTaskView["items"][number] }) {
  const [state, action, pending] = useActionState(confirmPackItemAction, {});
  const [requestId] = useState(() => crypto.randomUUID());
  return <Card><CardContent className="space-y-5 p-4 sm:p-6">
    <div className="grid gap-4 sm:grid-cols-[120px_1fr]">
      {item.primaryImageId ? <ProductImage imageId={item.primaryImageId} alt={item.product.name} className="aspect-square w-30 rounded-lg object-cover" /> : <div className="flex aspect-square w-30 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">No image</div>}
      <div><Badge variant="outline">แพ็กรายการนี้</Badge><p className="mt-2 font-mono text-lg font-semibold">{item.product.sku}</p><h2 className="text-xl font-semibold">{item.product.name}</h2><p className="mt-2 text-sm text-muted-foreground">ต้องแพ็ก {item.required_quantity} {item.product.unit}</p></div>
    </div>
    <form action={action} className="space-y-4">
      <input type="hidden" name="request_id" value={requestId} /><input type="hidden" name="item_id" value={item.id} />
      <div className="space-y-2"><Label htmlFor={`product-${item.id}`}>1. สแกน SKU หรือ Barcode</Label><Input id={`product-${item.id}`} name="product_code" autoFocus autoComplete="off" required placeholder="SKU / Barcode" className="h-12 font-mono text-base" /></div>
      <div className="space-y-2"><Label htmlFor={`qty-${item.id}`}>2. จำนวน</Label><Input id={`qty-${item.id}`} name="quantity" type="number" step="0.001" min="0.001" required defaultValue={item.required_quantity - item.packed_quantity} className="h-12 text-base" /></div>
      <Alert><ScanSearch /><AlertTitle>Barcode อ่านไม่ได้?</AlertTitle><AlertDescription>ใช้ Visual Search เพื่อดู candidate แล้วเลือกสินค้าด้วยตนเอง จากนั้นกลับมาสแกน/กรอก SKU ที่ยืนยันแล้ว ระบบจะไม่ auto-confirm จากรูป <Link href="/search/image" className="underline">เปิด Visual Search</Link></AlertDescription></Alert>
      <label className="flex items-start gap-3 rounded-lg border p-4"><Checkbox name="confirmed" className="mt-0.5" /><span className="text-sm">ตรวจ SKU และจำนวนแล้ว ยืนยันบันทึก PACK audit (ไม่หัก stock ซ้ำ)</span></label>
      {state.error || state.success ? <Alert variant={state.error ? "destructive" : "default"}>{state.error ? <CircleAlert /> : <Check />}<AlertTitle>{state.error ? "ห้ามแพ็กรายการนี้" : "บันทึกแล้ว"}</AlertTitle><AlertDescription>{state.error ?? state.success}</AlertDescription></Alert> : null}
      <Button type="submit" className="h-14 w-full text-base" disabled={pending}>{pending ? <LoaderCircle className="animate-spin" /> : <ScanBarcode />} ยืนยันแพ็กและไปสินค้าถัดไป</Button>
    </form>
  </CardContent></Card>;
}

function ItemHistory({ items }: { items: PackingTaskView["items"] }) {
  return <div className="space-y-2">{items.map((item) => <Card key={item.id}><CardContent className="flex items-center gap-3 p-3"><PackageCheck className="size-5 text-muted-foreground" /><div className="min-w-0 flex-1"><p className="truncate font-mono text-sm">{item.product.sku}</p><p className="truncate text-sm text-muted-foreground">{item.product.name}</p></div><Badge variant="outline">{item.packed_quantity}/{item.required_quantity}</Badge></CardContent></Card>)}</div>;
}
