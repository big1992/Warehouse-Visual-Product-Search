"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CirclePlus, LoaderCircle, Plus, Trash2 } from "lucide-react";
import { createPickingTaskAction } from "@/app/(protected)/picking/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Option = { id: string; label: string };
type Line = { key: string; product_id: string; location_id: string; quantity: string };
const newLine = (): Line => ({ key: crypto.randomUUID(), product_id: "", location_id: "", quantity: "1" });

export function CreatePickingTaskForm({ products, locations, pickers }: { products: Option[]; locations: Option[]; pickers: Option[] }) {
  const [state, action, pending] = useActionState(createPickingTaskAction, {});
  const [requestId] = useState(() => crypto.randomUUID());
  const [lines, setLines] = useState<Line[]>(() => [newLine()]);
  const serialized = JSON.stringify(lines.map(({ product_id, location_id, quantity }) => ({ product_id, location_id, quantity })));
  function update(key: string, field: keyof Omit<Line, "key">, value: string) {
    setLines((current) => current.map((line) => line.key === key ? { ...line, [field]: value } : line));
  }
  return <Card>
    <CardHeader><CardTitle className="flex items-center gap-2"><CirclePlus className="size-5" /> สร้าง Picking task</CardTitle></CardHeader>
    <CardContent><form action={action} className="space-y-5">
      <input type="hidden" name="request_id" value={requestId} /><input type="hidden" name="items" value={serialized} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2"><Label htmlFor="order_no">เลข Order</Label><Input id="order_no" name="order_no" maxLength={100} required placeholder="ORD-2026-0001" /></div>
        <div className="space-y-2"><Label htmlFor="assigned_to">มอบหมาย Picker (ไม่บังคับ)</Label><select id="assigned_to" name="assigned_to" className="h-9 w-full rounded-lg border bg-background px-3 text-sm"><option value="">รอ Picker รับจากคิว</option>{pickers.map((picker) => <option key={picker.id} value={picker.id}>{picker.label}</option>)}</select></div>
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between"><Label>รายการสินค้าและ Bin ต้นทาง</Label><Button type="button" size="sm" variant="outline" disabled={lines.length >= 100} onClick={() => setLines((current) => [...current, newLine()])}><Plus /> เพิ่ม SKU</Button></div>
        {lines.map((line, index) => <div key={line.key} className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_120px_auto] sm:items-end">
          <div className="space-y-1"><Label htmlFor={`product-${line.key}`}>สินค้า #{index + 1}</Label><select id={`product-${line.key}`} required value={line.product_id} onChange={(event) => update(line.key, "product_id", event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 text-sm"><option value="">เลือก SKU</option>{products.map((product) => <option key={product.id} value={product.id}>{product.label}</option>)}</select></div>
          <div className="space-y-1"><Label htmlFor={`location-${line.key}`}>Location</Label><select id={`location-${line.key}`} required value={line.location_id} onChange={(event) => update(line.key, "location_id", event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 text-sm"><option value="">เลือก Bin</option>{locations.map((location) => <option key={location.id} value={location.id}>{location.label}</option>)}</select></div>
          <div className="space-y-1"><Label htmlFor={`quantity-${line.key}`}>จำนวน</Label><Input id={`quantity-${line.key}`} type="number" min="0.001" step="0.001" required value={line.quantity} onChange={(event) => update(line.key, "quantity", event.target.value)} /></div>
          <Button type="button" size="icon" variant="outline" aria-label={`ลบสินค้า #${index + 1}`} disabled={lines.length === 1} onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}><Trash2 /></Button>
        </div>)}
      </div>
      {state.error || state.success ? <Alert variant={state.error ? "destructive" : "default"}><AlertTitle>{state.error ? "สร้าง Task ไม่สำเร็จ" : "สร้างแล้ว"}</AlertTitle><AlertDescription>{state.error ?? state.success}{state.taskId ? <> · <Link className="underline" href={`/picking/${state.taskId}`}>เปิด Task</Link></> : null}</AlertDescription></Alert> : null}
      <Button type="submit" className="h-11 w-full sm:w-auto" disabled={pending || !products.length || !locations.length}>{pending ? <LoaderCircle className="animate-spin" /> : <CirclePlus />} สร้าง Picking task</Button>
    </form></CardContent>
  </Card>;
}
