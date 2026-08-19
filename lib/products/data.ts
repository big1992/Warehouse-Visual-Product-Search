import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type Product = Database["public"]["Tables"]["products"]["Row"];
export type ProductImage = Database["public"]["Tables"]["product_images"]["Row"];
export type ProductSummary = Product & { primaryImageId: string | null };

export async function listActiveProductOptions(): Promise<Pick<Product, "id" | "sku" | "name">[]> {
  const supabase = await createClient();
  const result = await supabase.from("products").select("id, sku, name").eq("is_active", true).order("sku").limit(500);
  if (result.error) throw new Error("โหลดตัวเลือกสินค้าไม่สำเร็จ");
  return result.data;
}

export async function listProducts(query: string): Promise<ProductSummary[]> {
  const supabase = await createClient();
  const normalized = query.trim().slice(0, 100);
  let products: Product[] = [];

  if (!normalized) {
    const result = await supabase.from("products").select("*").order("updated_at", { ascending: false }).limit(50);
    if (result.error) throw new Error("โหลดรายการสินค้าไม่สำเร็จ");
    products = result.data;
  } else {
    const [skuResult, barcodeResult, nameResult] = await Promise.all([
      supabase.from("products").select("*").eq("sku", normalized.toUpperCase()).limit(10),
      supabase.from("products").select("*").eq("barcode", normalized).limit(10),
      supabase.from("products").select("*").ilike("name", `%${normalized}%`).limit(50),
    ]);
    if (skuResult.error || barcodeResult.error || nameResult.error) throw new Error("ค้นหาสินค้าไม่สำเร็จ");
    const byId = new Map<string, Product>();
    [...skuResult.data, ...barcodeResult.data, ...nameResult.data].forEach((product) => byId.set(product.id, product));
    products = [...byId.values()];
  }

  if (!products.length) return [];
  const imageResult = await supabase
    .from("product_images")
    .select("id, product_id")
    .in("product_id", products.map((product) => product.id))
    .eq("is_primary", true);
  if (imageResult.error) throw new Error("โหลดรูปสินค้าไม่สำเร็จ");
  const imageByProduct = new Map(imageResult.data.map((image) => [image.product_id, image.id]));
  return products.map((product) => ({ ...product, primaryImageId: imageByProduct.get(product.id) ?? null }));
}

export const getProduct = cache(async (id: string): Promise<{ product: Product; images: ProductImage[] } | null> => {
  const supabase = await createClient();
  const [productResult, imagesResult] = await Promise.all([
    supabase.from("products").select("*").eq("id", id).maybeSingle(),
    supabase.from("product_images").select("*").eq("product_id", id).order("is_primary", { ascending: false }).order("created_at"),
  ]);
  if (productResult.error || imagesResult.error) throw new Error("โหลดข้อมูลสินค้าไม่สำเร็จ");
  if (!productResult.data) return null;
  return { product: productResult.data, images: imagesResult.data };
});
