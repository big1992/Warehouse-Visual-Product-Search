import { z } from "zod";

const uuid = z.uuid("ข้อมูลอ้างอิงไม่ถูกต้อง");
const quantity = z.coerce.number().positive("จำนวนต้องมากกว่า 0").max(999999999999999.999);

export const warehouseSchema = z.object({
  code: z.string().trim().min(1, "กรุณากรอกรหัสคลัง").max(50).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(1, "กรุณากรอกชื่อคลัง").max(200),
});

const optionalLocationPart = z.string().trim().max(50).transform((value) => value || null);
export const locationSchema = z.object({
  warehouse_id: uuid,
  location_code: z.string().trim().min(1, "กรุณากรอกรหัส Location").max(100).transform((value) => value.toUpperCase()),
  zone: optionalLocationPart, rack: optionalLocationPart, shelf: optionalLocationPart, bin: optionalLocationPart,
});

export const receiveSchema = z.object({
  product_id: uuid, location_id: uuid, quantity, request_id: uuid,
  note: z.string().trim().max(500).transform((value) => value || null),
  confirmed: z.literal(true, "กรุณายืนยันรายการ"),
});

export const adjustmentSchema = z.object({
  product_id: uuid, location_id: uuid,
  quantity_delta: z.coerce.number().refine((value) => value !== 0, "จำนวนปรับต้องไม่เป็นศูนย์").refine((value) => Math.abs(value) <= 999999999999999.999, "จำนวนมากเกินไป"),
  request_id: uuid, note: z.string().trim().min(1, "กรุณาระบุเหตุผล").max(500),
  confirmed: z.literal(true, "กรุณายืนยันรายการ"),
});

export const transferSchema = z.object({
  product_id: uuid, source_location_id: uuid, destination_location_id: uuid, quantity, request_id: uuid,
  note: z.string().trim().max(500).transform((value) => value || null),
  confirmed: z.literal(true, "กรุณายืนยันรายการ"),
}).refine((value) => value.source_location_id !== value.destination_location_id, { message: "ต้นทางและปลายทางต้องไม่ซ้ำกัน" });
