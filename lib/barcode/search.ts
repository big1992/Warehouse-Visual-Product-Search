"use client";

import { normalizeBarcode } from "@/lib/barcode/detector";
import { createClient } from "@/lib/supabase/client";

export async function lookupBarcode(searchId: string, barcode: string) {
  const result = await createClient().rpc("lookup_product_by_barcode", { p_search_id: searchId, p_barcode: normalizeBarcode(barcode) });
  if (result.error) throw new Error("ค้นหา Barcode ไม่สำเร็จ กรุณาลองอีกครั้ง");
  const row = result.data[0];
  if (!row) throw new Error("ไม่ได้รับผลลัพธ์ Barcode จากระบบ");
  return row;
}

export async function confirmSearchProduct(searchId: string, productId: string) {
  const result = await createClient().rpc("confirm_search_result", { p_search_id: searchId, p_product_id: productId });
  if (result.error) throw new Error("ยืนยันสินค้าไม่สำเร็จ กรุณาลองอีกครั้ง");
  return result.data[0];
}

export function nextSearchStep(barcode: string | null, barcodeFound: boolean) {
  if (!barcode) return "VISUAL" as const;
  return barcodeFound ? "RESULT" as const : "VISUAL" as const;
}
