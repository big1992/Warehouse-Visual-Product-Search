import { PackageCheck } from "lucide-react";
import { CreatePackingTaskForm } from "@/components/packing/create-packing-task-form";
import { PackingQueue } from "@/components/packing/packing-queue";
import { Badge } from "@/components/ui/badge";
import { getCurrentProfile } from "@/lib/auth/profile";
import { getPackingQueue, getPackingSetup } from "@/lib/packing/data";

export default async function PackingPage() {
  const profile = await getCurrentProfile();
  const allowed = profile?.is_active && ["ADMIN", "WAREHOUSE_MANAGER", "PACKER"].includes(profile.role);
  if (!profile || !allowed) return <div className="space-y-4"><h1 className="text-2xl font-semibold">Packing</h1><p className="text-muted-foreground">บทบาทของคุณไม่มีสิทธิ์เข้าถึง Packing queue</p></div>;
  const manager = profile.role === "ADMIN" || profile.role === "WAREHOUSE_MANAGER";
  const [queue, setup] = await Promise.all([getPackingQueue(), manager ? getPackingSetup() : Promise.resolve({ orders: [], packers: [] })]);
  return <div className="space-y-6">
    <div><Badge>Phase 7 · Packing</Badge><h1 className="mt-2 flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl"><PackageCheck className="size-7" /> Packing queue</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">สแกน Order → ตรวจรายการ → สแกน SKU/Barcode และจำนวน → บันทึก Audit → ปิด Order</p></div>
    {manager ? <CreatePackingTaskForm orders={setup.orders} packers={setup.packers} /> : null}
    <section className="space-y-3"><h2 className="text-lg font-semibold">งานของคุณและประวัติ</h2><PackingQueue rows={queue} role={profile.role} packers={setup.packers} /></section>
  </div>;
}
