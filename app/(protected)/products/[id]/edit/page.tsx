import { notFound, redirect } from "next/navigation";
import { updateProductAction } from "@/app/(protected)/products/actions";
import { ProductForm } from "@/components/product/product-form";
import { Badge } from "@/components/ui/badge";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canManageProducts } from "@/lib/products/authorization";
import { getProduct } from "@/lib/products/data";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [data, profile] = await Promise.all([getProduct(id), getCurrentProfile()]);
  if (!data) notFound();
  if (!profile || !canManageProducts(profile.role)) redirect("/access-denied");
  const action = updateProductAction.bind(null, id);
  return <div className="space-y-6"><div><Badge>Product Master</Badge><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">แก้ไข {data.product.name}</h1><p className="text-sm text-muted-foreground">รูปใหม่จะผ่าน preprocessing ชุดเดียวกับการค้นหาด้วยภาพ</p></div><ProductForm action={action} product={data.product} existingImages={data.images} /></div>;
}
