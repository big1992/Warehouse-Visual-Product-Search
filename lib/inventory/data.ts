import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

type Warehouse = Database["public"]["Tables"]["warehouses"]["Row"];
type Location = Database["public"]["Tables"]["warehouse_locations"]["Row"];
type Product = Database["public"]["Tables"]["products"]["Row"];
type Balance = Database["public"]["Tables"]["inventory"]["Row"];
type Transaction = Database["public"]["Tables"]["inventory_transactions"]["Row"];

export type WarehouseWithLocations = Warehouse & { locations: Location[] };
export type InventoryOption = { id: string; label: string };
export type BalanceView = Balance & { product: Product; location: Location; warehouse: Warehouse };
export type TransactionView = Transaction & { product: Product; location: Location | null };

export const getWarehouseData = cache(async () => {
  const supabase = await createClient();
  const [warehouseResult, locationResult] = await Promise.all([
    supabase.from("warehouses").select("*").order("code"),
    supabase.from("warehouse_locations").select("*").order("location_code"),
  ]);
  if (warehouseResult.error || locationResult.error) throw new Error("โหลดข้อมูลคลังไม่สำเร็จ");
  const warehouses: WarehouseWithLocations[] = warehouseResult.data.map((warehouse) => ({
    ...warehouse, locations: locationResult.data.filter((location) => location.warehouse_id === warehouse.id),
  }));
  return { warehouses, locations: locationResult.data };
});

export const getInventoryOptions = cache(async () => {
  const supabase = await createClient();
  const [productResult, warehouseData] = await Promise.all([
    supabase.from("products").select("id, sku, name").eq("is_active", true).order("sku").limit(500),
    getWarehouseData(),
  ]);
  if (productResult.error) throw new Error("โหลดสินค้าไม่สำเร็จ");
  const warehouseById = new Map(warehouseData.warehouses.map((warehouse) => [warehouse.id, warehouse]));
  return {
    products: productResult.data.map((product) => ({ id: product.id, label: `${product.sku} · ${product.name}` })),
    locations: warehouseData.locations.filter((location) => location.is_active && warehouseById.get(location.warehouse_id)?.is_active).map((location) => ({
      id: location.id, label: `${warehouseById.get(location.warehouse_id)?.code ?? "?"} · ${location.location_code}`,
    })),
  };
});

export async function getInventoryOverview(query: string) {
  const supabase = await createClient();
  const [productResult, warehouseResult, locationResult, balanceResult, transactionResult] = await Promise.all([
    supabase.from("products").select("*").limit(500),
    supabase.from("warehouses").select("*").limit(100),
    supabase.from("warehouse_locations").select("*").limit(1000),
    supabase.from("inventory").select("*").order("updated_at", { ascending: false }).limit(500),
    supabase.from("inventory_transactions").select("*").order("created_at", { ascending: false }).limit(50),
  ]);
  if (productResult.error || warehouseResult.error || locationResult.error || balanceResult.error || transactionResult.error) throw new Error("โหลดสต็อกไม่สำเร็จ");
  const products = new Map(productResult.data.map((product) => [product.id, product]));
  const warehouses = new Map(warehouseResult.data.map((warehouse) => [warehouse.id, warehouse]));
  const locations = new Map(locationResult.data.map((location) => [location.id, location]));
  const normalized = query.trim().toLocaleLowerCase().slice(0, 100);
  const balances = balanceResult.data.flatMap((balance): BalanceView[] => {
    const product = products.get(balance.product_id); const location = locations.get(balance.location_id);
    const warehouse = location ? warehouses.get(location.warehouse_id) : undefined;
    if (!product || !location || !warehouse) return [];
    const haystack = `${product.sku} ${product.barcode ?? ""} ${product.name} ${warehouse.code} ${location.location_code}`.toLocaleLowerCase();
    return !normalized || haystack.includes(normalized) ? [{ ...balance, product, location, warehouse }] : [];
  });
  const transactions = transactionResult.data.flatMap((transaction): TransactionView[] => {
    const product = products.get(transaction.product_id);
    if (!product) return [];
    return [{ ...transaction, product, location: transaction.location_id ? locations.get(transaction.location_id) ?? null : null }];
  });
  return { balances, transactions };
}
