import { redirect } from "next/navigation";
import { adjustStockAction } from "@/app/(protected)/inventory/actions";
import { MovementPage } from "@/components/inventory/movement-page";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canMutateInventory } from "@/lib/inventory/authorization";
export default async function AdjustPage() { const profile = await getCurrentProfile(); if (!profile || !canMutateInventory(profile.role)) redirect("/access-denied"); return <MovementPage title="ปรับยอดสต็อก" description="ใช้ค่าบวกเพื่อเพิ่ม ค่าลบเพื่อลด และต้องระบุเหตุผลทุกครั้ง" mode="adjust" action={adjustStockAction} />; }
