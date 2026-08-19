import { z } from "zod";

const uuid = z.string().uuid("รหัสไม่ถูกต้อง");

export const createPackingTaskSchema = z.object({
  request_id: uuid,
  order_id: uuid,
  assigned_to: z.union([uuid, z.literal("")]).transform((value) => value || null),
});

export const assignPackingTaskSchema = z.object({ task_id: uuid, packer_id: uuid });

export const acceptPackingTaskSchema = z.object({
  task_id: uuid,
  order_no: z.string().trim().min(1, "กรุณาสแกนเลข Order").max(100),
});

export const confirmPackItemSchema = z.object({
  request_id: uuid,
  item_id: uuid,
  product_code: z.string().trim().min(1, "กรุณาสแกน SKU หรือ Barcode").max(100),
  quantity: z.coerce.number().positive("จำนวนต้องมากกว่า 0").max(999999999),
  confirmed: z.literal(true, { error: "กรุณายืนยันว่าตรวจ SKU และจำนวนแล้ว" }),
});
