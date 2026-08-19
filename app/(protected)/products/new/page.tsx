import { redirect } from "next/navigation";
import { createProductAction } from "@/app/(protected)/products/actions";
import { ProductForm } from "@/components/product/product-form";
import { Badge } from "@/components/ui/badge";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canManageProducts } from "@/lib/products/authorization";

export default async function NewProductPage() {
  const profile = await getCurrentProfile();
  if (!profile || !canManageProducts(profile.role)) redirect("/access-denied");
  return <div className="space-y-6"><div><Badge>Product Master</Badge><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">เพิ่มสินค้า</h1><p className="text-sm text-muted-foreground">SKU และ Barcode ต้องไม่ซ้ำกับสินค้าที่มีอยู่</p></div><ProductForm action={createProductAction} /></div>;
}
