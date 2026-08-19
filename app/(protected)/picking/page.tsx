import { ClipboardList } from "lucide-react";
import { CreatePickingTaskForm } from "@/components/picking/create-picking-task-form";
import { PickingQueue } from "@/components/picking/picking-queue";
import { Badge } from "@/components/ui/badge";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getPickingQueue, getPickingSetup } from "@/lib/picking/data";

export default async function PickingPage() {
  const profile = await getCurrentProfile();
  const allowed = profile?.is_active && ["ADMIN", "WAREHOUSE_MANAGER", "PICKER"].includes(profile.role);
  if (!profile || !allowed) return <div className="space-y-4"><h1 className="text-2xl font-semibold">Picking</h1><p className="text-muted-foreground">บทบาทของคุณไม่มีสิทธิ์เข้าถึง Picking queue</p></div>;
  const manager = profile.role === "ADMIN" || profile.role === "WAREHOUSE_MANAGER";
  const [queue, setup] = await Promise.all([getPickingQueue(), manager ? getPickingSetup() : Promise.resolve({ products: [], locations: [], pickers: [] })]);
  return <div className="space-y-6">
    <div><Badge>Phase 6 · Picking</Badge><h1 className="mt-2 flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl"><ClipboardList className="size-7" /> Picking queue</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">รับงาน ตรวจ Bin → SKU/Barcode → จำนวน แล้วระบบหัก stock และเขียน ledger แบบ atomic</p></div>
    {manager ? <CreatePickingTaskForm products={setup.products} locations={setup.locations} pickers={setup.pickers} /> : null}
    <section className="space-y-3"><h2 className="text-lg font-semibold">งานของคุณและประวัติ</h2><PickingQueue rows={queue} role={profile.role} pickers={setup.pickers} /></section>
  </div>;
}
