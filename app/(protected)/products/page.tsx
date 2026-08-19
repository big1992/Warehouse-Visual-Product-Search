import Link from "next/link";
import { PackageOpen, Plus, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ProductImage } from "@/components/product/product-image";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canManageProducts } from "@/lib/products/authorization";
import { listProducts } from "@/lib/products/data";

export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const query = (await searchParams).q ?? "";
  const [products, profile] = await Promise.all([listProducts(query), getCurrentProfile()]);
  const canManage = profile ? canManageProducts(profile.role) : false;

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div><Badge>Phase 2 · Product Master</Badge><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">สินค้า</h1><p className="text-sm text-muted-foreground">ค้นหาด้วย SKU, Barcode หรือชื่อสินค้า</p></div>
      {canManage ? <Button asChild><Link href="/products/new"><Plus /> เพิ่มสินค้า</Link></Button> : null}
    </div>
    <form className="flex gap-2" action="/products">
      <div className="relative flex-1"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input name="q" defaultValue={query} className="pl-9" placeholder="SKU, Barcode หรือชื่อสินค้า" maxLength={100} /></div>
      <Button type="submit" variant="secondary">ค้นหา</Button>
    </form>
    {!products.length ? <Card><CardContent className="flex min-h-56 flex-col items-center justify-center gap-3 text-center"><PackageOpen className="size-10 text-muted-foreground" /><div><p className="font-medium">ไม่พบสินค้า</p><p className="text-sm text-muted-foreground">{query ? "ลองเปลี่ยนคำค้นหา" : "ยังไม่มีสินค้าในระบบ"}</p></div>{canManage && !query ? <Button asChild><Link href="/products/new">เพิ่มสินค้ารายการแรก</Link></Button> : null}</CardContent></Card> :
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{products.map((product) => <Link key={product.id} href={`/products/${product.id}`} className="group rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary/40 hover:shadow-md">
        <div className="flex gap-4">
          <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">{product.primaryImageId ? <ProductImage imageId={product.primaryImageId} alt={product.name} className="size-full object-cover" /> : <PackageOpen className="size-8 text-muted-foreground" />}</div>
          <div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-2"><p className="truncate font-semibold group-hover:text-primary">{product.name}</p><Badge variant={product.is_active ? "secondary" : "outline"}>{product.is_active ? "Active" : "Inactive"}</Badge></div><p className="mt-1 font-mono text-sm">{product.sku}</p><p className="mt-3 truncate text-xs text-muted-foreground">{product.barcode || product.brand || "ไม่มี Barcode"}</p></div>
        </div>
      </Link>)}</div>}
  </div>;
}
