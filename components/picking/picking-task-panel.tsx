"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Check, CircleAlert, LoaderCircle, MapPin, PackageCheck, ScanBarcode } from "lucide-react";
import { confirmPickItemAction } from "@/app/(protected)/picking/actions";
import { ProductImage } from "@/components/product/product-image";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PickingTaskView } from "@/lib/picking/data";

export function PickingTaskPanel({ view }: { view: PickingTaskView }) {
  const current = view.items.find((item) => !item.completed_at);
  if (view.task.status === "COMPLETED" || !current) return <div className="space-y-4"><Alert><Check /><AlertTitle>Picking เสร็จสมบูรณ์</AlertTitle><AlertDescription>หยิบครบ {view.items.length} รายการและบันทึก Inventory ledger แล้ว</AlertDescription></Alert><ItemHistory items={view.items} /><Button asChild variant="outline"><Link href="/picking">กลับคิว Picking</Link></Button></div>;
  if (view.task.status !== "IN_PROGRESS") return <Alert><CircleAlert /><AlertTitle>Task ยังไม่เริ่ม</AlertTitle><AlertDescription>มอบหมายให้ Picker และกด “รับงานและเริ่มหยิบ” จากหน้าคิวก่อน</AlertDescription></Alert>;
  const completed = view.items.filter((item) => item.completed_at).length;
  return <div className="space-y-5">
    <div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">รายการ {completed + 1} จาก {view.items.length}</p><div className="mt-1 h-2 w-48 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary" style={{ width: `${(completed / view.items.length) * 100}%` }} /></div></div><Badge>{view.task.status}</Badge></div>
    <PickItemForm key={current.id} item={current} />
    {completed ? <div><h2 className="mb-3 font-semibold">หยิบแล้ว</h2><ItemHistory items={view.items.filter((item) => item.completed_at)} /></div> : null}
  </div>;
}

function PickItemForm({ item }: { item: PickingTaskView["items"][number] }) {
  const [state, action, pending] = useActionState(confirmPickItemAction, {});
  const [requestId] = useState(() => crypto.randomUUID());
  return <Card><CardContent className="space-y-5 p-4 sm:p-6">
    <div className="grid gap-4 sm:grid-cols-[120px_1fr]">
      {item.primaryImageId ? <ProductImage imageId={item.primaryImageId} alt={item.product.name} className="aspect-square w-30 rounded-lg object-cover" /> : <div className="flex aspect-square w-30 items-center justify-center rounded-lg bg-muted text-xs text-muted-foreground">No image</div>}
      <div><Badge variant="outline">หยิบรายการนี้</Badge><p className="mt-2 font-mono text-lg font-semibold">{item.product.sku}</p><h2 className="text-xl font-semibold">{item.product.name}</h2><p className="mt-2 flex items-center gap-2 text-sm"><MapPin className="size-4" /> Bin <strong className="font-mono text-base">{item.location.location_code}</strong></p><p className="mt-1 text-sm text-muted-foreground">ต้องหยิบ {item.required_quantity} {item.product.unit} · ใน Bin มี {item.stockQuantity}</p></div>
    </div>
    <form action={action} className="space-y-4">
      <input type="hidden" name="request_id" value={requestId} /><input type="hidden" name="item_id" value={item.id} />
      <div className="space-y-2"><Label htmlFor={`bin-${item.id}`}>1. สแกน Bin</Label><Input id={`bin-${item.id}`} name="location_code" autoFocus autoComplete="off" required placeholder={item.location.location_code} className="h-12 font-mono text-base" /></div>
      <div className="space-y-2"><Label htmlFor={`product-${item.id}`}>2. สแกน SKU หรือ Barcode</Label><Input id={`product-${item.id}`} name="product_code" autoComplete="off" required placeholder="SKU / Barcode" className="h-12 font-mono text-base" /></div>
      <div className="space-y-2"><Label htmlFor={`qty-${item.id}`}>3. จำนวน</Label><Input id={`qty-${item.id}`} name="quantity" type="number" step="0.001" min="0.001" required defaultValue={item.required_quantity - item.picked_quantity} className="h-12 text-base" /></div>
      <label className="flex items-start gap-3 rounded-lg border p-4"><Checkbox name="confirmed" className="mt-0.5" /><span className="text-sm">ตรวจ Bin, SKU และจำนวนแล้ว ยืนยันให้หัก stock และเขียน ledger พร้อมกัน</span></label>
      {state.error || state.success ? <Alert variant={state.error ? "destructive" : "default"}>{state.error ? <CircleAlert /> : <Check />}<AlertTitle>{state.error ? "ห้ามหยิบรายการนี้" : "บันทึกแล้ว"}</AlertTitle><AlertDescription>{state.error ?? state.success}</AlertDescription></Alert> : null}
      <Button type="submit" className="h-14 w-full text-base" disabled={pending}>{pending ? <LoaderCircle className="animate-spin" /> : <ScanBarcode />} ยืนยันหยิบและไปสินค้าถัดไป</Button>
    </form>
  </CardContent></Card>;
}

function ItemHistory({ items }: { items: PickingTaskView["items"] }) {
  return <div className="space-y-2">{items.map((item) => <Card key={item.id}><CardContent className="flex items-center gap-3 p-3"><PackageCheck className="size-5 text-muted-foreground" /><div className="min-w-0 flex-1"><p className="truncate font-mono text-sm">{item.product.sku}</p><p className="truncate text-sm text-muted-foreground">{item.product.name} · {item.location.location_code}</p></div><Badge variant="outline">{item.picked_quantity}/{item.required_quantity}</Badge></CardContent></Card>)}</div>;
}
