import { redirect } from "next/navigation";
import { receiveStockAction } from "@/app/(protected)/inventory/actions";
import { MovementPage } from "@/components/inventory/movement-page";
import { getCurrentProfile } from "@/lib/auth/profile";
import { canMutateInventory } from "@/lib/inventory/authorization";
export default async function ReceivePage() { const profile = await getCurrentProfile(); if (!profile || !canMutateInventory(profile.role)) redirect("/access-denied"); return <MovementPage title="รับสินค้าเข้าคลัง" description="เพิ่ม balance และสร้าง RECEIVE ledger ภายใต้ transaction เดียว" mode="receive" action={receiveStockAction} />; }
