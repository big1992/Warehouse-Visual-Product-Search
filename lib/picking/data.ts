import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

type QueueRow = Database["public"]["Functions"]["get_picking_queue"]["Returns"][number];
type PickingTask = Database["public"]["Tables"]["picking_tasks"]["Row"];
type PickingItem = Database["public"]["Tables"]["picking_items"]["Row"];
type Product = Database["public"]["Tables"]["products"]["Row"];
type Location = Database["public"]["Tables"]["warehouse_locations"]["Row"];

export type PickingItemView = PickingItem & {
  product: Product;
  location: Location;
  primaryImageId: string | null;
  stockQuantity: number;
};

export type PickingTaskView = {
  task: PickingTask;
  order: Database["public"]["Tables"]["orders"]["Row"];
  items: PickingItemView[];
};

export const getPickingQueue = cache(async (): Promise<QueueRow[]> => {
  const supabase = await createClient();
  const result = await supabase.rpc("get_picking_queue");
  if (result.error) throw new Error("โหลดคิว Picking ไม่สำเร็จ");
  return result.data;
});

export const getPickingSetup = cache(async () => {
  const supabase = await createClient();
  const [products, locations, warehouses, pickers] = await Promise.all([
    supabase.from("products").select("id, sku, name").eq("is_active", true).order("sku").limit(500),
    supabase.from("warehouse_locations").select("id, warehouse_id, location_code").eq("is_active", true).order("location_code").limit(1000),
    supabase.from("warehouses").select("id, code").eq("is_active", true).limit(100),
    supabase.from("profiles").select("id, display_name").eq("role", "PICKER").eq("is_active", true).limit(100),
  ]);
  if (products.error || locations.error || warehouses.error || pickers.error) throw new Error("โหลดตัวเลือก Picking ไม่สำเร็จ");
  const warehouseCodes = new Map(warehouses.data.map((warehouse) => [warehouse.id, warehouse.code]));
  return {
    products: products.data.map((product) => ({ id: product.id, label: `${product.sku} · ${product.name}` })),
    locations: locations.data.map((location) => ({ id: location.id, label: `${warehouseCodes.get(location.warehouse_id) ?? "?"} · ${location.location_code}` })),
    pickers: pickers.data.map((picker) => ({ id: picker.id, label: picker.display_name?.trim() || `Picker ${picker.id.slice(0, 8)}` })),
  };
});

export const getPickingTask = cache(async (taskId: string): Promise<PickingTaskView | null> => {
  const supabase = await createClient();
  const taskResult = await supabase.from("picking_tasks").select("*").eq("id", taskId).maybeSingle();
  if (taskResult.error) throw new Error("โหลด Picking task ไม่สำเร็จ");
  if (!taskResult.data) return null;
  const task = taskResult.data;
  const [orderResult, itemResult] = await Promise.all([
    supabase.from("orders").select("*").eq("id", task.order_id).single(),
    supabase.from("picking_items").select("*").eq("picking_task_id", task.id).order("completed_at", { ascending: true }).order("id"),
  ]);
  if (orderResult.error || itemResult.error) throw new Error("โหลดรายละเอียด Picking ไม่สำเร็จ");
  const productIds = [...new Set(itemResult.data.map((item) => item.product_id))];
  const locationIds = [...new Set(itemResult.data.map((item) => item.location_id))];
  const [productsResult, locationsResult, imagesResult, inventoryResult] = await Promise.all([
    supabase.from("products").select("*").in("id", productIds),
    supabase.from("warehouse_locations").select("*").in("id", locationIds),
    supabase.from("product_images").select("id, product_id").in("product_id", productIds).eq("is_primary", true),
    supabase.from("inventory").select("product_id, location_id, quantity").in("product_id", productIds).in("location_id", locationIds),
  ]);
  if (productsResult.error || locationsResult.error || imagesResult.error || inventoryResult.error) throw new Error("โหลดสินค้าและ Location สำหรับ Picking ไม่สำเร็จ");
  const products = new Map(productsResult.data.map((product) => [product.id, product]));
  const locations = new Map(locationsResult.data.map((location) => [location.id, location]));
  const images = new Map(imagesResult.data.map((image) => [image.product_id, image.id]));
  const stock = new Map(inventoryResult.data.map((row) => [`${row.product_id}:${row.location_id}`, row.quantity]));
  const items = itemResult.data.flatMap((item): PickingItemView[] => {
    const product = products.get(item.product_id); const location = locations.get(item.location_id);
    if (!product || !location) return [];
    return [{ ...item, product, location, primaryImageId: images.get(item.product_id) ?? null, stockQuantity: stock.get(`${item.product_id}:${item.location_id}`) ?? 0 }];
  });
  return { task, order: orderResult.data, items };
});
