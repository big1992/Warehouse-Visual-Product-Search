import Link from "next/link";
import { notFound } from "next/navigation";
import { Edit3, ImageOff } from "lucide-react";
import { ProductImage } from "@/components/product/product-image";
import { RemoveImageButton } from "@/components/product/remove-image-button";
import { ImageIndexButton } from "@/components/visual-search/image-index-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canManageProducts } from "@/lib/products/authorization";
import { getProduct } from "@/lib/products/data";
import { getActiveEmbeddingModel } from "@/lib/vision/data";

const typeLabels = { FRONT: "ด้านหน้า", BACK: "ด้านหลัง", SIDE: "ด้านข้าง", TOP: "ด้านบน", PACKAGING: "บรรจุภัณฑ์", OTHER: "อื่น ๆ" };

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [data, profile, embeddingModel] = await Promise.all([getProduct(id), getCurrentProfile(), getActiveEmbeddingModel()]);
  if (!data) notFound();
  const canManage = profile ? canManageProducts(profile.role) : false;
  const { product, images } = data;
  const fields = [["Barcode", product.barcode], ["แบรนด์", product.brand], ["หมวดหมู่", product.category], ["รุ่น", product.model], ["สี", product.color], ["ขนาด", product.size], ["หน่วย", product.unit], ["น้ำหนัก", product.weight === null ? null : `${product.weight} kg`]];
  return <div className="space-y-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><div className="flex items-center gap-2"><Badge variant={product.is_active ? "default" : "outline"}>{product.is_active ? "Active" : "Inactive"}</Badge><span className="font-mono text-sm text-muted-foreground">{product.sku}</span></div><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{product.name}</h1></div>{canManage ? <Button asChild><Link href={`/products/${product.id}/edit`}><Edit3 /> แก้ไขสินค้า</Link></Button> : null}</div>
    <Card><CardHeader><CardTitle>รายละเอียดสินค้า</CardTitle></CardHeader><CardContent className="space-y-5">{product.description ? <p className="whitespace-pre-wrap text-sm">{product.description}</p> : null}<dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{fields.map(([label, value]) => <div key={label as string}><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-1 text-sm font-medium">{value || "—"}</dd></div>)}</dl></CardContent></Card>
    <Card><CardHeader><CardTitle>รูปสินค้า ({images.length})</CardTitle></CardHeader><CardContent>{!images.length ? <div className="flex min-h-40 flex-col items-center justify-center gap-2 text-muted-foreground"><ImageOff className="size-8" /><p className="text-sm">ยังไม่มีรูปสินค้า</p></div> : <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{images.map((image) => <div key={image.id} className="space-y-3 rounded-lg border p-3"><ProductImage imageId={image.id} alt={`${product.name} ${typeLabels[image.image_type]}`} className="aspect-square w-full rounded-md object-cover" /><div className="flex items-center justify-between gap-2"><div className="flex gap-2"><Badge variant="outline">{typeLabels[image.image_type]}</Badge>{image.is_primary ? <Badge>รูปหลัก</Badge> : null}</div>{canManage ? <RemoveImageButton productId={product.id} imageId={image.id} /> : null}</div>{canManage ? <ImageIndexButton productId={product.id} imageId={image.id} model={embeddingModel} /> : null}</div>)}</div>}</CardContent></Card>
  </div>;
}
