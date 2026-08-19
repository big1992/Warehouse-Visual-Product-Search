import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { StockMovementForm } from "@/components/inventory/stock-movement-form";
import type { InventoryActionState } from "@/app/(protected)/inventory/actions";
import { getInventoryOptions } from "@/lib/inventory/data";

export async function MovementPage({ title, description, mode, action }: { title: string; description: string; mode: "receive" | "transfer" | "adjust"; action: (state: InventoryActionState, formData: FormData) => Promise<InventoryActionState> }) {
  const options = await getInventoryOptions();
  const missingSetup = !options.products.length || !options.locations.length;
  return <div className="mx-auto max-w-2xl space-y-6"><div><Badge>Atomic Stock RPC</Badge><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1><p className="text-sm text-muted-foreground">{description}</p></div>{missingSetup ? <Alert><AlertTitle>ข้อมูลตั้งต้นยังไม่ครบ</AlertTitle><AlertDescription>ต้องมีสินค้า Active และ Location Active อย่างน้อยหนึ่งรายการก่อนทำสต็อก</AlertDescription></Alert> : null}<StockMovementForm mode={mode} action={action} products={options.products} locations={options.locations} /></div>;
}
