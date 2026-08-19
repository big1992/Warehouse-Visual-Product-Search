"use server";

import { revalidatePath } from "next/cache";
import { requireInventoryOperator } from "@/lib/inventory/authorization";
import { adjustmentSchema, receiveSchema, transferSchema } from "@/lib/inventory/schema";

export type InventoryActionState = { error?: string; success?: string };

function rpcErrorMessage(message: string) {
  if (message.includes("insufficient stock")) return "สต็อกไม่เพียงพอ รายการทั้งหมดถูกยกเลิก";
  if (message.includes("active product not found")) return "ไม่พบสินค้าที่เปิดใช้งาน";
  if (message.includes("active warehouse location not found")) return "ไม่พบ Location ที่เปิดใช้งาน";
  if (message.includes("not authorized")) return "คุณไม่มีสิทธิ์ทำรายการสต็อก";
  return "ทำรายการสต็อกไม่สำเร็จ กรุณาลองอีกครั้ง";
}

function commonForm(formData: FormData) {
  return { product_id: formData.get("product_id"), request_id: formData.get("request_id"), note: formData.get("note") ?? "", confirmed: formData.get("confirmed") === "on" };
}

export async function receiveStockAction(_state: InventoryActionState, formData: FormData): Promise<InventoryActionState> {
  const authorization = await requireInventoryOperator();
  if ("error" in authorization) return { error: authorization.error };
  const parsed = receiveSchema.safeParse({ ...commonForm(formData), location_id: formData.get("location_id"), quantity: formData.get("quantity") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลรับสต็อกไม่ถูกต้อง" };
  const { data, error } = await authorization.supabase.rpc("receive_stock", {
    p_product_id: parsed.data.product_id, p_location_id: parsed.data.location_id, p_quantity: parsed.data.quantity,
    p_request_id: parsed.data.request_id, p_note: parsed.data.note,
  });
  if (error) return { error: rpcErrorMessage(error.message) };
  revalidatePath("/inventory");
  return { success: data[0]?.applied === false ? "คำขอนี้เคยถูกบันทึกแล้ว ระบบไม่เพิ่มสต็อกซ้ำ" : `รับสต็อกสำเร็จ ยอดคงเหลือ ${data[0]?.quantity ?? 0}` };
}

export async function adjustStockAction(_state: InventoryActionState, formData: FormData): Promise<InventoryActionState> {
  const authorization = await requireInventoryOperator();
  if ("error" in authorization) return { error: authorization.error };
  const parsed = adjustmentSchema.safeParse({ ...commonForm(formData), location_id: formData.get("location_id"), quantity_delta: formData.get("quantity_delta") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลปรับสต็อกไม่ถูกต้อง" };
  const { data, error } = await authorization.supabase.rpc("adjust_stock", {
    p_product_id: parsed.data.product_id, p_location_id: parsed.data.location_id, p_quantity_delta: parsed.data.quantity_delta,
    p_request_id: parsed.data.request_id, p_note: parsed.data.note,
  });
  if (error) return { error: rpcErrorMessage(error.message) };
  revalidatePath("/inventory");
  return { success: data[0]?.applied === false ? "คำขอนี้เคยถูกบันทึกแล้ว ระบบไม่ปรับสต็อกซ้ำ" : `ปรับสต็อกสำเร็จ ยอดคงเหลือ ${data[0]?.quantity ?? 0}` };
}

export async function transferStockAction(_state: InventoryActionState, formData: FormData): Promise<InventoryActionState> {
  const authorization = await requireInventoryOperator();
  if ("error" in authorization) return { error: authorization.error };
  const parsed = transferSchema.safeParse({
    ...commonForm(formData), source_location_id: formData.get("source_location_id"), destination_location_id: formData.get("destination_location_id"), quantity: formData.get("quantity"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลโอนสต็อกไม่ถูกต้อง" };
  const { data, error } = await authorization.supabase.rpc("transfer_stock", {
    p_product_id: parsed.data.product_id, p_source_location_id: parsed.data.source_location_id,
    p_destination_location_id: parsed.data.destination_location_id, p_quantity: parsed.data.quantity,
    p_request_id: parsed.data.request_id, p_note: parsed.data.note,
  });
  if (error) return { error: rpcErrorMessage(error.message) };
  revalidatePath("/inventory");
  const result = data[0];
  return { success: result?.applied === false ? "คำขอนี้เคยถูกบันทึกแล้ว ระบบไม่โอนสต็อกซ้ำ" : `โอนสำเร็จ ต้นทางเหลือ ${result?.source_quantity ?? 0} ปลายทางมี ${result?.destination_quantity ?? 0}` };
}
