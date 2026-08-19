import Link from "next/link";
import { ClipboardList, ListChecks, PackageCheck, ScanBarcode } from "lucide-react";
import { MetricsGrid } from "@/components/dashboard/metrics-grid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/auth/profile";
import { roleLabel } from "@/lib/auth/roles";
import { getDashboardMetrics } from "@/lib/dashboard/data";

export default async function DashboardPage() {
  const profile = await getCurrentProfile();
  const manager = profile?.is_active && (profile.role === "ADMIN" || profile.role === "WAREHOUSE_MANAGER");
  const metrics = manager ? await getDashboardMetrics() : null;
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Badge>Phase 8 · Dashboard & Hardening</Badge>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Warehouse operations dashboard</h1>
        <p className="max-w-2xl text-sm text-muted-foreground sm:text-base">
          บทบาท {profile ? roleLabel(profile.role) : "VIEWER"} · ข้อมูลล่าสุดจาก Supabase ในขณะเปิดหน้า
        </p>
      </div>
      {metrics ? <><MetricsGrid metrics={metrics} /><Card><CardHeader><CardTitle>การกำกับดูแล</CardTitle><CardDescription>ตรวจเหตุการณ์สำคัญแบบอ่านอย่างเดียว พร้อม keyset pagination</CardDescription></CardHeader><CardContent><Button asChild><Link href="/audit"><ClipboardList /> เปิด Audit trail</Link></Button></CardContent></Card></> : <OperatorDashboard role={profile?.role ?? "VIEWER"} />}
    </div>
  );
}

function OperatorDashboard({ role }: { role: string }) {
  const destination = role === "PICKER" ? "/picking" : role === "PACKER" ? "/packing" : role === "INVENTORY" ? "/inventory" : "/search/image";
  const label = role === "PICKER" ? "เปิด Picking queue" : role === "PACKER" ? "เปิด Packing queue" : role === "INVENTORY" ? "เปิด Inventory" : "เปิด Product search";
  const Icon = role === "PICKER" ? ListChecks : role === "PACKER" ? PackageCheck : role === "INVENTORY" ? ClipboardList : ScanBarcode;
  return <Card><CardHeader><CardTitle>พื้นที่ปฏิบัติงาน</CardTitle><CardDescription>ตัวเลขรวมและ Audit trail จำกัดเฉพาะ Admin และ Warehouse Manager</CardDescription></CardHeader><CardContent><Button asChild className="h-12"><Link href={destination}><Icon /> {label}</Link></Button></CardContent></Card>;
}
