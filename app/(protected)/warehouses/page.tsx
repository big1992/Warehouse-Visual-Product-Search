import { MapPin, Warehouse as WarehouseIcon } from "lucide-react";
import { WarehouseForms } from "@/components/inventory/warehouse-forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canManageWarehouses } from "@/lib/inventory/authorization";
import { getWarehouseData } from "@/lib/inventory/data";

export default async function WarehousesPage() {
  const [{ warehouses }, profile] = await Promise.all([getWarehouseData(), getCurrentProfile()]);
  const canManage = profile ? canManageWarehouses(profile.role) : false;
  return <div className="space-y-6">
    <div><Badge>Phase 3 · Warehouse</Badge><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">คลังและ Location</h1><p className="text-sm text-muted-foreground">โครงสร้าง Warehouse → Zone → Rack → Shelf → Bin</p></div>
    {canManage ? <WarehouseForms warehouses={warehouses.filter((warehouse) => warehouse.is_active).map(({ id, code, name }) => ({ id, code, name }))} /> : null}
    {!warehouses.length ? <Card><CardContent className="flex min-h-44 flex-col items-center justify-center gap-2 text-center"><WarehouseIcon className="size-9 text-muted-foreground" /><p className="font-medium">ยังไม่มีคลังสินค้า</p><p className="text-sm text-muted-foreground">ADMIN หรือ WAREHOUSE_MANAGER สามารถเพิ่มคลังได้</p></CardContent></Card> :
      <div className="grid gap-4 lg:grid-cols-2">{warehouses.map((warehouse) => <Card key={warehouse.id}><CardHeader><div className="flex items-start justify-between gap-3"><div><CardTitle className="flex items-center gap-2"><WarehouseIcon className="size-5" /> {warehouse.code}</CardTitle><p className="mt-1 text-sm text-muted-foreground">{warehouse.name}</p></div><Badge variant={warehouse.is_active ? "secondary" : "outline"}>{warehouse.is_active ? "Active" : "Inactive"}</Badge></div></CardHeader><CardContent>
        {!warehouse.locations.length ? <p className="text-sm text-muted-foreground">ยังไม่มี Location</p> : <div className="grid gap-2 sm:grid-cols-2">{warehouse.locations.map((location) => <div key={location.id} className="rounded-lg border p-3"><div className="flex items-center gap-2 font-mono text-sm font-semibold"><MapPin className="size-4" /> {location.location_code}</div><p className="mt-1 text-xs text-muted-foreground">Zone {location.zone || "—"} · Rack {location.rack || "—"} · Shelf {location.shelf || "—"} · Bin {location.bin || "—"}</p></div>)}</div>}
      </CardContent></Card>)}</div>}
  </div>;
}
