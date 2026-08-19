import { z } from "zod";
import type { ProductImageType } from "@/lib/database.types";

export const PRODUCT_IMAGE_TYPES = ["FRONT", "BACK", "SIDE", "TOP", "PACKAGING", "OTHER"] as const;
export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_PRODUCT_IMAGE_DIMENSION = 1024;
export const PRODUCT_IMAGE_MIME_TYPE = "image/webp";

const optionalText = (max: number) => z.string().trim().max(max).transform((value) => value || null);

export const productSchema = z.object({
  sku: z.string().trim().min(1, "กรุณากรอก SKU").max(100).transform((value) => value.toUpperCase()),
  barcode: optionalText(100),
  name: z.string().trim().min(1, "กรุณากรอกชื่อสินค้า").max(200),
  description: optionalText(2000),
  brand: optionalText(120),
  category: optionalText(120),
  model: optionalText(120),
  color: optionalText(80),
  size: optionalText(80),
  unit: z.string().trim().min(1, "กรุณากรอกหน่วย").max(30).transform((value) => value.toUpperCase()),
  weight: z.union([z.literal(""), z.coerce.number().min(0, "น้ำหนักต้องไม่ติดลบ").max(999999999.999)]).transform((value) => value === "" ? null : value),
  is_active: z.boolean(),
});

export type ProductInput = z.infer<typeof productSchema>;

export function parseProductFormData(formData: FormData) {
  return productSchema.safeParse({
    sku: formData.get("sku"), barcode: formData.get("barcode"), name: formData.get("name"),
    description: formData.get("description"), brand: formData.get("brand"), category: formData.get("category"),
    model: formData.get("model"), color: formData.get("color"), size: formData.get("size"), unit: formData.get("unit"),
    weight: formData.get("weight"), is_active: formData.get("is_active") === "on",
  });
}

export function isProductImageType(value: unknown): value is ProductImageType {
  return typeof value === "string" && PRODUCT_IMAGE_TYPES.includes(value as ProductImageType);
}

export function validateProcessedImage(file: File): string | null {
  if (file.type !== PRODUCT_IMAGE_MIME_TYPE) return "รูปภาพต้องผ่านการแปลงเป็น WebP";
  if (file.size <= 0) return "ไฟล์รูปภาพว่างเปล่า";
  if (file.size > MAX_PRODUCT_IMAGE_BYTES) return "รูปภาพต้องมีขนาดไม่เกิน 5 MB";
  return null;
}
