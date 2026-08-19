"use server";

import { revalidatePath } from "next/cache";
import { requireWarehouseManager } from "@/lib/inventory/authorization";
import { locationSchema, warehouseSchema } from "@/lib/inventory/schema";

export type WarehouseActionState = { error?: string; success?: string };

export async function createWarehouseAction(_state: WarehouseActionState, formData: FormData): Promise<WarehouseActionState> {
  const authorization = await requireWarehouseManager();
  if ("error" in authorization) return { error: authorization.error };
  const parsed = warehouseSchema.safeParse({ code: formData.get("code"), name: formData.get("name") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูลคลังไม่ถูกต้อง" };
  const { error } = await authorization.supabase.from("warehouses").insert(parsed.data);
  if (error) return { error: error.code === "23505" ? "รหัสคลังนี้มีอยู่แล้ว" : "เพิ่มคลังไม่สำเร็จ" };
  revalidatePath("/warehouses"); revalidatePath("/inventory");
  return { success: `เพิ่มคลัง ${parsed.data.code} แล้ว` };
}

export async function createLocationAction(_state: WarehouseActionState, formData: FormData): Promise<WarehouseActionState> {
  const authorization = await requireWarehouseManager();
  if ("error" in authorization) return { error: authorization.error };
  const parsed = locationSchema.safeParse({
    warehouse_id: formData.get("warehouse_id"), location_code: formData.get("location_code"), zone: formData.get("zone"),
    rack: formData.get("rack"), shelf: formData.get("shelf"), bin: formData.get("bin"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "ข้อมูล Location ไม่ถูกต้อง" };
  const { error } = await authorization.supabase.from("warehouse_locations").insert(parsed.data);
  if (error) return { error: error.code === "23505" ? "รหัส Location นี้มีอยู่แล้วในคลัง" : "เพิ่ม Location ไม่สำเร็จ" };
  revalidatePath("/warehouses"); revalidatePath("/inventory");
  return { success: `เพิ่ม Location ${parsed.data.location_code} แล้ว` };
}
