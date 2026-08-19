import { AlertTriangle, Box, CheckCircle2, ClipboardList, PackageCheck, PackageSearch, ScanSearch, ShoppingCart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { DashboardMetrics } from "@/lib/dashboard/data";

export function MetricsGrid({ metrics }: { metrics: DashboardMetrics }) {
  const cards = [
    { title: "Orders วันนี้", value: metrics.orders_today.toLocaleString("th-TH"), description: "สร้างตามวัน Asia/Bangkok", icon: ShoppingCart },
    { title: "Picking", value: `${metrics.picking_waiting} / ${metrics.picking_active}`, description: "รอ / กำลังหยิบ", icon: ClipboardList },
    { title: "Packing", value: `${metrics.packing_waiting} / ${metrics.packing_active}`, description: "รอ / กำลังแพ็ก", icon: PackageCheck },
    { title: "Packed วันนี้", value: metrics.packed_today.toLocaleString("th-TH"), description: "Order ที่ปิดงานวันนี้", icon: CheckCircle2 },
    { title: "สินค้าที่ใช้งาน", value: metrics.active_product_count.toLocaleString("th-TH"), description: "Active product master", icon: PackageSearch },
    { title: "สต็อกรวม", value: metrics.total_stock.toLocaleString("th-TH", { maximumFractionDigits: 3 }), description: "รวมทุก Bin", icon: Box },
    { title: "Stock alerts", value: `${metrics.low_stock_product_count} / ${metrics.out_of_stock_product_count}`, description: "ต่ำ (≤5) / หมด", icon: AlertTriangle, warning: metrics.low_stock_product_count + metrics.out_of_stock_product_count > 0 },
    { title: "Visual Search วันนี้", value: metrics.visual_searches_today.toLocaleString("th-TH"), description: "เฉพาะโหมดรูปภาพ", icon: ScanSearch },
    { title: "Visual confirmations", value: `${metrics.visual_confirmations_today}/${metrics.visual_searches_today}`, description: `${metrics.visual_confirmation_rate.toLocaleString("th-TH", { maximumFractionDigits: 1 })}% ยืนยัน candidate`, icon: CheckCircle2 },
  ];
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{cards.map(({ title, value, description, icon: Icon, warning }) => <Card key={title}>
    <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2"><div><CardDescription>{title}</CardDescription><CardTitle className="mt-1 text-3xl tabular-nums">{value}</CardTitle></div><div className={`rounded-lg p-2 ${warning ? "bg-amber-100 text-amber-800" : "bg-muted text-muted-foreground"}`}><Icon className="size-5" /></div></CardHeader>
    <CardContent><p className="text-xs text-muted-foreground">{description}</p>{warning ? <Badge variant="outline" className="mt-2 border-amber-300 text-amber-800">ต้องตรวจสอบ</Badge> : null}</CardContent>
  </Card>)}</div>;
}
