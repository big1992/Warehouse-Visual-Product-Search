import Link from "next/link";
import { ArrowLeftRight, ClipboardClock, PackageOpen, Plus, Search, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canMutateInventory } from "@/lib/inventory/authorization";
import { getInventoryOverview } from "@/lib/inventory/data";

const transactionLabels: Record<string, string> = { RECEIVE: "รับเข้า", TRANSFER_IN: "โอนเข้า", TRANSFER_OUT: "โอนออก", ADJUST_IN: "ปรับเพิ่ม", ADJUST_OUT: "ปรับลด", PICK: "หยิบ", PACK: "แพ็ก", RETURN: "คืน", DAMAGED: "เสียหาย" };
const quantityFormat = new Intl.NumberFormat("th-TH", { minimumFractionDigits: 0, maximumFractionDigits: 3 });

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = (await searchParams).q ?? "";
  const [{ balances, transactions }, profile] = await Promise.all([getInventoryOverview(query), getCurrentProfile()]);
  const canMutate = profile ? canMutateInventory(profile.role) : false;
  const totalQuantity = balances.reduce((sum, balance) => sum + Number(balance.quantity), 0);
  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><Badge>Phase 3 · Inventory</Badge><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">สต็อกสินค้า</h1><p className="text-sm text-muted-foreground">ดู SKU, Location, จำนวนคงเหลือ และ ledger</p></div>{canMutate ? <div className="flex flex-wrap gap-2"><Button asChild><Link href="/inventory/receive"><Plus /> รับเข้า</Link></Button><Button asChild variant="outline"><Link href="/inventory/transfer"><ArrowLeftRight /> โอน</Link></Button><Button asChild variant="outline"><Link href="/inventory/adjust"><SlidersHorizontal /> ปรับยอด</Link></Button></div> : null}</div>
    <form className="flex gap-2" action="/inventory"><div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input name="q" defaultValue={query} className="pl-9" placeholder="SKU, Barcode, ชื่อสินค้า หรือ Location" maxLength={100} /></div><Button type="submit" variant="secondary">ค้นหา</Button></form>
    <div className="grid gap-4 sm:grid-cols-3"><Metric label="รายการ Balance" value={String(balances.length)} /><Metric label="จำนวนรวมในผลลัพธ์" value={quantityFormat.format(totalQuantity)} /><Metric label="Ledger ล่าสุด" value={String(transactions.length)} /></div>
    <section className="space-y-3"><h2 className="text-lg font-semibold">ยอดคงเหลือตาม Location</h2>{!balances.length ? <Card><CardContent className="flex min-h-44 flex-col items-center justify-center gap-2 text-center"><PackageOpen className="size-9 text-muted-foreground" /><p className="font-medium">ไม่พบยอดสต็อก</p><p className="text-sm text-muted-foreground">{query ? "ลองเปลี่ยนคำค้นหา" : "เริ่มจากรับสินค้าเข้าคลัง"}</p></CardContent></Card> : <div className="grid gap-3 lg:grid-cols-2">{balances.map((balance) => <Card key={balance.id}><CardContent className="flex items-center gap-4 pt-6"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{balance.product.name}</p><p className="font-mono text-sm text-muted-foreground">{balance.product.sku}</p><p className="mt-2 text-sm">{balance.warehouse.code} · <span className="font-mono">{balance.location.location_code}</span></p></div><div className="text-right"><p className="text-2xl font-semibold tabular-nums">{quantityFormat.format(Number(balance.quantity))}</p><p className="text-xs text-muted-foreground">{balance.product.unit}</p></div></CardContent></Card>)}</div>}</section>
    <section className="space-y-3"><h2 className="flex items-center gap-2 text-lg font-semibold"><ClipboardClock className="size-5" /> Ledger ล่าสุด</h2>{!transactions.length ? <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">ยังไม่มีรายการเคลื่อนไหว</p> : <div className="space-y-2">{transactions.map((transaction) => <div key={transaction.id} className="flex items-center gap-3 rounded-lg border bg-card p-3"><Badge variant="outline">{transactionLabels[transaction.transaction_type] ?? transaction.transaction_type}</Badge><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{transaction.product.sku} · {transaction.product.name}</p><p className="text-xs text-muted-foreground">{transaction.location?.location_code ?? "—"} · {new Date(transaction.created_at).toLocaleString("th-TH")}</p></div><p className={`font-mono font-semibold ${Number(transaction.quantity) > 0 ? "text-emerald-600" : "text-destructive"}`}>{Number(transaction.quantity) > 0 ? "+" : ""}{quantityFormat.format(Number(transaction.quantity))}</p></div>)}</div>}</section>
  </div>;
}

function Metric({ label, value }: { label: string; value: string }) { return <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">{label}</CardTitle></CardHeader><CardContent><p className="text-2xl font-semibold">{value}</p></CardContent></Card>; }
