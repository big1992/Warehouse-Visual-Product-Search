"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";
import { acceptPickingTaskSchema, assignPickingTaskSchema, confirmPickItemSchema, createPickingTaskSchema } from "@/lib/picking/schema";

export type PickingActionState = { error?: string; success?: string; taskId?: string };

function rpcError(message: string) {
  if (message.includes("wrong bin")) return "Bin ไม่ตรงกับงาน ห้ามหยิบสินค้า กรุณาตรวจ Location อีกครั้ง";
  if (message.includes("wrong sku or barcode")) return "SKU หรือ Barcode ไม่ตรงกับรายการ ห้ามหยิบสินค้านี้";
  if (message.includes("remaining required quantity")) return "จำนวนไม่ตรงกับยอดที่ต้องหยิบ";
  if (message.includes("insufficient stock")) return "สต็อกใน Bin ไม่เพียงพอ รายการทั้งหมดถูก rollback";
  if (message.includes("assigned to another") || message.includes("not available")) return "Task นี้ถูกมอบหมายให้ Picker คนอื่นแล้ว";
  if (message.includes("already completed")) return "รายการนี้เสร็จแล้ว ระบบไม่หักสต็อกซ้ำ";
  if (message.includes("not authorized")) return "คุณไม่มีสิทธิ์ทำ Picking รายการนี้";
  if (message.includes("duplicate key") || message.includes("orders_order_no_key")) return "เลข Order นี้มีอยู่แล้ว";
  return "ทำรายการ Picking ไม่สำเร็จ กรุณาลองอีกครั้ง";
}

async function context(roles: string[]) {
  const profile = await getCurrentProfile();
  if (!profile?.is_active || !roles.includes(profile.role)) return { error: "คุณไม่มีสิทธิ์ทำรายการนี้" } as const;
  return { supabase: await createClient(), profile } as const;
}

export async function createPickingTaskAction(_state: PickingActionState, formData: FormData): Promise<PickingActionState> {
  const authorization = await context(["ADMIN", "WAREHOUSE_MANAGER"]);
  if ("error" in authorization) return { error: authorization.error };
  let items: unknown;
  try { items = JSON.parse(String(formData.get("items") ?? "[]")); } catch { return { error: "รายการสินค้าไม่ถูกต้อง" }; }
  const parsed = createPickingTaskSchema.safeParse({ request_id: formData.get("request_id"), order_no: formData.get("order_no"), assigned_to: formData.get("assigned_to") ?? "", items });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูล Picking task ไม่ถูกต้อง" };
  const result = await authorization.supabase.rpc("create_picking_task", { p_request_id: parsed.data.request_id, p_order_no: parsed.data.order_no, p_items: parsed.data.items, p_assigned_to: parsed.data.assigned_to });
  if (result.error) return { error: rpcError(result.error.message) };
  revalidatePath("/picking");
  return { success: result.data[0]?.created === false ? "คำขอนี้ถูกสร้างไว้แล้ว" : "สร้าง Picking task แล้ว", taskId: result.data[0]?.task_id };
}

export async function assignPickingTaskAction(_state: PickingActionState, formData: FormData): Promise<PickingActionState> {
  const authorization = await context(["ADMIN", "WAREHOUSE_MANAGER"]);
  if ("error" in authorization) return { error: authorization.error };
  const parsed = assignPickingTaskSchema.safeParse({ task_id: formData.get("task_id"), picker_id: formData.get("picker_id") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลมอบหมายไม่ถูกต้อง" };
  const result = await authorization.supabase.rpc("assign_picking_task", { p_task_id: parsed.data.task_id, p_picker_id: parsed.data.picker_id });
  if (result.error) return { error: rpcError(result.error.message) };
  revalidatePath("/picking");
  return { success: result.data[0]?.changed === false ? "Task นี้มอบหมายให้ Picker คนนี้อยู่แล้ว" : "มอบหมาย Task แล้ว" };
}

export async function acceptPickingTaskAction(_state: PickingActionState, formData: FormData): Promise<PickingActionState> {
  const authorization = await context(["PICKER"]);
  if ("error" in authorization) return { error: authorization.error };
  const parsed = acceptPickingTaskSchema.safeParse({ task_id: formData.get("task_id") });
  if (!parsed.success) return { error: "Picking task ไม่ถูกต้อง" };
  const result = await authorization.supabase.rpc("accept_picking_task", { p_task_id: parsed.data.task_id });
  if (result.error) return { error: rpcError(result.error.message) };
  revalidatePath(`/picking/${parsed.data.task_id}`);
  redirect(`/picking/${parsed.data.task_id}`);
}

export async function confirmPickItemAction(_state: PickingActionState, formData: FormData): Promise<PickingActionState> {
  const authorization = await context(["ADMIN", "WAREHOUSE_MANAGER", "PICKER"]);
  if ("error" in authorization) return { error: authorization.error };
  const parsed = confirmPickItemSchema.safeParse({ request_id: formData.get("request_id"), item_id: formData.get("item_id"), location_code: formData.get("location_code"), product_code: formData.get("product_code"), quantity: formData.get("quantity"), confirmed: formData.get("confirmed") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลยืนยันการหยิบไม่ถูกต้อง" };
  const result = await authorization.supabase.rpc("confirm_pick_item", { p_request_id: parsed.data.request_id, p_item_id: parsed.data.item_id, p_location_code: parsed.data.location_code, p_product_code: parsed.data.product_code, p_quantity: parsed.data.quantity });
  if (result.error) return { error: rpcError(result.error.message) };
  revalidatePath("/picking");
  revalidatePath(`/picking/${result.data[0]?.task_id ?? ""}`);
  revalidatePath("/inventory");
  return { success: result.data[0]?.applied === false ? "รายการนี้ถูกยืนยันไว้แล้ว ระบบไม่หักสต็อกซ้ำ" : result.data[0]?.task_status === "COMPLETED" ? "หยิบครบทุกสินค้าแล้ว Task เสร็จสมบูรณ์" : "ยืนยันรายการแล้ว ไปสินค้าถัดไป", taskId: result.data[0]?.task_id };
}
