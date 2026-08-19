import { redirect } from "next/navigation";
import { transferStockAction } from "@/app/(protected)/inventory/actions";
import { MovementPage } from "@/components/inventory/movement-page";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canMutateInventory } from "@/lib/inventory/authorization";
export default async function TransferPage() { const profile = await getCurrentProfile(); if (!profile || !canMutateInventory(profile.role)) redirect("/access-denied"); return <MovementPage title="โอนสต็อก" description="ล็อกต้นทางและปลายทางตามลำดับคงที่ พร้อมบันทึก TRANSFER_OUT/IN คู่กัน" mode="transfer" action={transferStockAction} />; }
