"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/profile";
import { acceptPackingTaskSchema, assignPackingTaskSchema, confirmPackItemSchema, createPackingTaskSchema } from "@/lib/packing/schema";
import { createClient } from "@/lib/supabase/server";

export type PackingActionState = { error?: string; success?: string; taskId?: string };

function rpcError(message: string) {
  if (message.includes("wrong order number")) return "เลข Order ไม่ตรงกับ Task ห้ามเริ่มแพ็ก กรุณาสแกนใหม่";
  if (message.includes("wrong sku or barcode")) return "SKU หรือ Barcode ไม่ตรงกับรายการ ห้ามแพ็กสินค้านี้";
  if (message.includes("remaining required quantity")) return "จำนวนไม่ตรงกับยอดที่ต้องแพ็ก";
  if (message.includes("only PICKED")) return "Order ต้องหยิบครบและอยู่สถานะ PICKED ก่อน";
  if (message.includes("assigned to another") || message.includes("not available")) return "Task นี้ถูกมอบหมายให้ Packer คนอื่นแล้ว";
  if (message.includes("already completed")) return "รายการนี้เสร็จแล้ว ระบบไม่บันทึกซ้ำ";
  if (message.includes("not authorized")) return "คุณไม่มีสิทธิ์ทำ Packing รายการนี้";
  if (message.includes("packing_tasks_order_key")) return "Order นี้มี Packing task แล้ว";
  return "ทำรายการ Packing ไม่สำเร็จ กรุณาลองอีกครั้ง";
}

async function context(roles: string[]) {
  const profile = await getCurrentProfile();
  if (!profile?.is_active || !roles.includes(profile.role)) return { error: "คุณไม่มีสิทธิ์ทำรายการนี้" } as const;
  return { supabase: await createClient() } as const;
}

export async function createPackingTaskAction(_state: PackingActionState, formData: FormData): Promise<PackingActionState> {
  const authorization = await context(["ADMIN", "WAREHOUSE_MANAGER"]);
  if ("error" in authorization) return { error: authorization.error };
  const parsed = createPackingTaskSchema.safeParse({ request_id: formData.get("request_id"), order_id: formData.get("order_id"), assigned_to: formData.get("assigned_to") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูล Packing task ไม่ถูกต้อง" };
  const result = await authorization.supabase.rpc("create_packing_task", { p_request_id: parsed.data.request_id, p_order_id: parsed.data.order_id, p_assigned_to: parsed.data.assigned_to });
  if (result.error) return { error: rpcError(result.error.message) };
  revalidatePath("/packing");
  return { success: result.data[0]?.created === false ? "คำขอนี้ถูกสร้างไว้แล้ว" : "สร้าง Packing task แล้ว", taskId: result.data[0]?.task_id };
}

export async function assignPackingTaskAction(_state: PackingActionState, formData: FormData): Promise<PackingActionState> {
  const authorization = await context(["ADMIN", "WAREHOUSE_MANAGER"]);
  if ("error" in authorization) return { error: authorization.error };
  const parsed = assignPackingTaskSchema.safeParse({ task_id: formData.get("task_id"), packer_id: formData.get("packer_id") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลมอบหมายไม่ถูกต้อง" };
  const result = await authorization.supabase.rpc("assign_packing_task", { p_task_id: parsed.data.task_id, p_packer_id: parsed.data.packer_id });
  if (result.error) return { error: rpcError(result.error.message) };
  revalidatePath("/packing");
  return { success: result.data[0]?.changed === false ? "Task นี้มอบหมายให้ Packer คนนี้อยู่แล้ว" : "มอบหมาย Task แล้ว" };
}

export async function acceptPackingTaskAction(_state: PackingActionState, formData: FormData): Promise<PackingActionState> {
  const authorization = await context(["PACKER"]);
  if ("error" in authorization) return { error: authorization.error };
  const parsed = acceptPackingTaskSchema.safeParse({ task_id: formData.get("task_id"), order_no: formData.get("order_no") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูล Order ไม่ถูกต้อง" };
  const result = await authorization.supabase.rpc("accept_packing_task", { p_task_id: parsed.data.task_id, p_order_no: parsed.data.order_no });
  if (result.error) return { error: rpcError(result.error.message) };
  revalidatePath(`/packing/${parsed.data.task_id}`);
  redirect(`/packing/${parsed.data.task_id}`);
}

export async function confirmPackItemAction(_state: PackingActionState, formData: FormData): Promise<PackingActionState> {
  const authorization = await context(["ADMIN", "WAREHOUSE_MANAGER", "PACKER"]);
  if ("error" in authorization) return { error: authorization.error };
  const parsed = confirmPackItemSchema.safeParse({ request_id: formData.get("request_id"), item_id: formData.get("item_id"), product_code: formData.get("product_code"), quantity: formData.get("quantity"), confirmed: formData.get("confirmed") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลยืนยันการแพ็กไม่ถูกต้อง" };
  const result = await authorization.supabase.rpc("confirm_pack_item", { p_request_id: parsed.data.request_id, p_item_id: parsed.data.item_id, p_product_code: parsed.data.product_code, p_quantity: parsed.data.quantity });
  if (result.error) return { error: rpcError(result.error.message) };
  revalidatePath("/packing");
  revalidatePath(`/packing/${result.data[0]?.task_id ?? ""}`);
  return { success: result.data[0]?.applied === false ? "รายการนี้ถูกยืนยันไว้แล้ว ระบบไม่บันทึกซ้ำ" : result.data[0]?.task_status === "COMPLETED" ? "แพ็กครบทุกสินค้าแล้ว Task เสร็จสมบูรณ์" : "ยืนยันรายการแล้ว ไปสินค้าถัดไป", taskId: result.data[0]?.task_id };
}
