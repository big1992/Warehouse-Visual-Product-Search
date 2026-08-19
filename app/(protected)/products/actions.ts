"use server";

import { revalidatePath } from "next/cache";
import { requireProductManager } from "@/lib/products/authorization";
import { parseProductFormData } from "@/lib/products/schema";

export type ProductActionState = { error?: string; productId?: string; saved?: boolean; submissionId?: string };

function databaseErrorMessage(code: string | undefined) {
  if (code === "23505") return "SKU หรือ Barcode นี้มีอยู่แล้ว";
  return "บันทึกสินค้าไม่สำเร็จ กรุณาลองอีกครั้ง";
}

export async function createProductAction(_state: ProductActionState, formData: FormData): Promise<ProductActionState> {
  const authorization = await requireProductManager();
  if ("error" in authorization) return { error: authorization.error };
  const parsed = parseProductFormData(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลสินค้าไม่ถูกต้อง" };

  const productId = crypto.randomUUID();
  const result = await authorization.supabase.from("products").insert({ id: productId, ...parsed.data });
  if (result.error) return { error: databaseErrorMessage(result.error.code) };
  revalidatePath("/products");
  return { productId, saved: true, submissionId: crypto.randomUUID() };
}

export async function updateProductAction(productId: string, _state: ProductActionState, formData: FormData): Promise<ProductActionState> {
  const authorization = await requireProductManager();
  if ("error" in authorization) return { error: authorization.error };
  const parsed = parseProductFormData(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลสินค้าไม่ถูกต้อง" };

  const result = await authorization.supabase.from("products").update(parsed.data).eq("id", productId).select("id").maybeSingle();
  if (result.error) return { error: databaseErrorMessage(result.error.code) };
  if (!result.data) return { error: "ไม่พบสินค้า หรือคุณไม่มีสิทธิ์แก้ไข" };
  revalidatePath("/products");
  revalidatePath(`/products/${productId}`);
  return { productId, saved: true, submissionId: crypto.randomUUID() };
}

export async function removeProductImageAction(productId: string, imageId: string) {
  const authorization = await requireProductManager();
  if ("error" in authorization) return;
  const result = await authorization.supabase
    .from("product_images").select("storage_path").eq("id", imageId).eq("product_id", productId).maybeSingle();
  if (!result.data) return;
  const storageResult = await authorization.supabase.storage.from("product-images").remove([result.data.storage_path]);
  if (storageResult.error) return;
  await authorization.supabase.from("product_images").delete().eq("id", imageId).eq("product_id", productId);
  revalidatePath(`/products/${productId}`);
  revalidatePath(`/products/${productId}/edit`);
}
