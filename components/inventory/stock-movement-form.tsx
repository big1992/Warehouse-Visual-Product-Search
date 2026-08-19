"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { LoaderCircle } from "lucide-react";
import type { InventoryActionState } from "@/app/(protected)/inventory/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { InventoryOption } from "@/lib/inventory/data";

type Mode = "receive" | "transfer" | "adjust";
type Action = (state: InventoryActionState, formData: FormData) => Promise<InventoryActionState>;

export function StockMovementForm({ mode, action, products, locations }: { mode: Mode; action: Action; products: InventoryOption[]; locations: InventoryOption[] }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [requestId] = useState(() => crypto.randomUUID());
  const config = {
    receive: { quantityName: "quantity", quantityLabel: "จำนวนรับเข้า", noteLabel: "หมายเหตุ (ไม่บังคับ)", submit: "ยืนยันรับสต็อก" },
    transfer: { quantityName: "quantity", quantityLabel: "จำนวนโอน", noteLabel: "หมายเหตุ (ไม่บังคับ)", submit: "ยืนยันโอนสต็อก" },
    adjust: { quantityName: "quantity_delta", quantityLabel: "จำนวนที่ปรับ (+ เพิ่ม / - ลด)", noteLabel: "เหตุผลการปรับ", submit: "ยืนยันปรับสต็อก" },
  }[mode];
  return <Card><CardContent className="pt-6"><form action={formAction} className="space-y-5">
    <input type="hidden" name="request_id" value={requestId} />
    <OptionSelect name="product_id" label="สินค้า" placeholder="เลือก SKU" options={products} />
    {mode === "transfer" ? <div className="grid gap-4 sm:grid-cols-2"><OptionSelect name="source_location_id" label="Location ต้นทาง" placeholder="เลือกต้นทาง" options={locations} /><OptionSelect name="destination_location_id" label="Location ปลายทาง" placeholder="เลือกปลายทาง" options={locations} /></div> : <OptionSelect name="location_id" label="Location" placeholder="เลือก Location" options={locations} />}
    <div className="space-y-2"><Label htmlFor={config.quantityName}>{config.quantityLabel}</Label><Input id={config.quantityName} name={config.quantityName} type="number" step="0.001" required /></div>
    <div className="space-y-2"><Label htmlFor="note">{config.noteLabel}</Label><Textarea id="note" name="note" required={mode === "adjust"} maxLength={500} /></div>
    <label className="flex items-start gap-3 rounded-lg border p-4"><Checkbox name="confirmed" className="mt-0.5" /><span className="text-sm">ตรวจสอบ SKU, Location และจำนวนแล้ว ยืนยันให้ระบบบันทึก balance และ ledger พร้อมกัน</span></label>
    {state.error || state.success ? <Alert variant={state.error ? "destructive" : "default"}><AlertTitle>{state.error ? "ทำรายการไม่สำเร็จ" : "บันทึกแล้ว"}</AlertTitle><AlertDescription>{state.error ?? state.success}</AlertDescription></Alert> : null}
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button asChild type="button" variant="outline"><Link href="/inventory">กลับหน้าสต็อก</Link></Button><Button type="submit" disabled={pending || !products.length || !locations.length}>{pending ? <LoaderCircle className="animate-spin" /> : null}{config.submit}</Button></div>
  </form></CardContent></Card>;
}

function OptionSelect({ name, label, placeholder, options }: { name: string; label: string; placeholder: string; options: InventoryOption[] }) {
  return <div className="space-y-2"><Label>{label}</Label><Select name={name}><SelectTrigger className="w-full"><SelectValue placeholder={placeholder} /></SelectTrigger><SelectContent>{options.map((option) => <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>)}</SelectContent></Select></div>;
}
