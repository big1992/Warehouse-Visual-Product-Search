import { cache } from "react";
import type { Database } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

type QueueRow = Database["public"]["Functions"]["get_packing_queue"]["Returns"][number];
type PackingTask = Database["public"]["Tables"]["packing_tasks"]["Row"];
type PackingItem = Database["public"]["Tables"]["packing_items"]["Row"];
type Product = Database["public"]["Tables"]["products"]["Row"];

export type PackingItemView = PackingItem & { product: Product; primaryImageId: string | null };
export type PackingTaskView = {
  task: PackingTask;
  order: Database["public"]["Tables"]["orders"]["Row"];
  items: PackingItemView[];
};

export const getPackingQueue = cache(async (): Promise<QueueRow[]> => {
  const supabase = await createClient();
  const result = await supabase.rpc("get_packing_queue");
  if (result.error) throw new Error("โหลดคิว Packing ไม่สำเร็จ");
  return result.data;
});

export const getPackingSetup = cache(async () => {
  const supabase = await createClient();
  const [orders, tasks, packers] = await Promise.all([
    supabase.from("orders").select("id, order_no").eq("status", "PICKED").order("created_at").limit(500),
    supabase.from("packing_tasks").select("order_id").limit(1000),
    supabase.from("profiles").select("id, display_name").eq("role", "PACKER").eq("is_active", true).limit(100),
  ]);
  if (orders.error || tasks.error || packers.error) throw new Error("โหลดตัวเลือก Packing ไม่สำเร็จ");
  const taskOrders = new Set(tasks.data.map((task) => task.order_id));
  return {
    orders: orders.data.filter((order) => !taskOrders.has(order.id)).map((order) => ({ id: order.id, label: order.order_no })),
    packers: packers.data.map((packer) => ({ id: packer.id, label: packer.display_name?.trim() || `Packer ${packer.id.slice(0, 8)}` })),
  };
});

export const getPackingTask = cache(async (taskId: string): Promise<PackingTaskView | null> => {
  const supabase = await createClient();
  const taskResult = await supabase.from("packing_tasks").select("*").eq("id", taskId).maybeSingle();
  if (taskResult.error) throw new Error("โหลด Packing task ไม่สำเร็จ");
  if (!taskResult.data) return null;
  const task = taskResult.data;
  const [orderResult, itemResult] = await Promise.all([
    supabase.from("orders").select("*").eq("id", task.order_id).single(),
    supabase.from("packing_items").select("*").eq("packing_task_id", task.id).order("completed_at", { ascending: true }).order("id"),
  ]);
  if (orderResult.error || itemResult.error) throw new Error("โหลดรายละเอียด Packing ไม่สำเร็จ");
  const productIds = [...new Set(itemResult.data.map((item) => item.product_id))];
  const [productsResult, imagesResult] = await Promise.all([
    supabase.from("products").select("*").in("id", productIds),
    supabase.from("product_images").select("id, product_id").in("product_id", productIds).eq("is_primary", true),
  ]);
  if (productsResult.error || imagesResult.error) throw new Error("โหลดสินค้าสำหรับ Packing ไม่สำเร็จ");
  const products = new Map(productsResult.data.map((product) => [product.id, product]));
  const images = new Map(imagesResult.data.map((image) => [image.product_id, image.id]));
  const items = itemResult.data.flatMap((item): PackingItemView[] => {
    const product = products.get(item.product_id);
    return product ? [{ ...item, product, primaryImageId: images.get(item.product_id) ?? null }] : [];
  });
  return { task, order: orderResult.data, items };
});
