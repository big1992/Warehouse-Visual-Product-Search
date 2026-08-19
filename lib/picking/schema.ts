import { z } from "zod";

const uuid = z.string().uuid("รหัสคำขอไม่ถูกต้อง");

export const pickingLineSchema = z.object({
  product_id: uuid,
  location_id: uuid,
  quantity: z.coerce.number().positive("จำนวนต้องมากกว่า 0").max(999999999),
});

export const createPickingTaskSchema = z.object({
  request_id: uuid,
  order_no: z.string().trim().min(1, "กรุณาระบุเลข Order").max(100, "เลข Order ยาวเกินไป"),
  assigned_to: z.union([uuid, z.literal("")]).transform((value) => value || null),
  items: z.array(pickingLineSchema).min(1, "ต้องมีสินค้าอย่างน้อย 1 รายการ").max(100),
}).superRefine((value, context) => {
  if (new Set(value.items.map((item) => item.product_id)).size !== value.items.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "สินค้าแต่ละ SKU เพิ่มได้เพียงหนึ่งครั้งต่อ Order" });
  }
});

export const assignPickingTaskSchema = z.object({ task_id: uuid, picker_id: uuid });
export const acceptPickingTaskSchema = z.object({ task_id: uuid });
export const confirmPickItemSchema = z.object({
  request_id: uuid,
  item_id: uuid,
  location_code: z.string().trim().min(1, "กรุณาสแกน Bin").max(100),
  product_code: z.string().trim().min(1, "กรุณาสแกน SKU หรือ Barcode").max(100),
  quantity: z.coerce.number().positive("จำนวนต้องมากกว่า 0").max(999999999),
  confirmed: z.literal(true, { error: "กรุณายืนยันว่าตรวจ Bin, SKU และจำนวนแล้ว" }),
});
