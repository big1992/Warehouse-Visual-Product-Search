"use client";

import { useActionState } from "react";
import { LoaderCircle, MapPin, Warehouse } from "lucide-react";
import { createLocationAction, createWarehouseAction } from "@/app/(protected)/warehouses/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function WarehouseForms({ warehouses }: { warehouses: { id: string; code: string; name: string }[] }) {
  const [warehouseState, warehouseAction, warehousePending] = useActionState(createWarehouseAction, {});
  const [locationState, locationAction, locationPending] = useActionState(createLocationAction, {});
  return <div className="grid gap-4 lg:grid-cols-2">
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><Warehouse className="size-5" /> เพิ่มคลัง</CardTitle></CardHeader><CardContent>
      <form action={warehouseAction} className="space-y-4"><Field label="รหัสคลัง" name="code" placeholder="MAIN" required /><Field label="ชื่อคลัง" name="name" placeholder="คลังหลัก" required />
        <Status state={warehouseState} /><Button className="w-full" disabled={warehousePending}>{warehousePending ? <LoaderCircle className="animate-spin" /> : null} เพิ่มคลัง</Button></form>
    </CardContent></Card>
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><MapPin className="size-5" /> เพิ่ม Location</CardTitle></CardHeader><CardContent>
      <form action={locationAction} className="space-y-4"><div className="space-y-2"><Label>คลัง</Label><Select name="warehouse_id"><SelectTrigger className="w-full"><SelectValue placeholder="เลือกคลัง" /></SelectTrigger><SelectContent>{warehouses.map((warehouse) => <SelectItem key={warehouse.id} value={warehouse.id}>{warehouse.code} · {warehouse.name}</SelectItem>)}</SelectContent></Select></div>
        <Field label="Location Code" name="location_code" placeholder="A-03-02-08" required /><div className="grid grid-cols-2 gap-3"><Field label="Zone" name="zone" /><Field label="Rack" name="rack" /><Field label="Shelf" name="shelf" /><Field label="Bin" name="bin" /></div>
        <Status state={locationState} /><Button className="w-full" disabled={locationPending || !warehouses.length}>{locationPending ? <LoaderCircle className="animate-spin" /> : null} เพิ่ม Location</Button></form>
    </CardContent></Card>
  </div>;
}

function Field({ label, name, ...props }: { label: string; name: string } & React.ComponentProps<typeof Input>) {
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} {...props} /></div>;
}
function Status({ state }: { state: { error?: string; success?: string } }) {
  if (!state.error && !state.success) return null;
  return <Alert variant={state.error ? "destructive" : "default"}><AlertDescription>{state.error ?? state.success}</AlertDescription></Alert>;
}
