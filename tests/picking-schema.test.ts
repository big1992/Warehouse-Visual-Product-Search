import { describe, expect, it } from "vitest";
import { confirmPickItemSchema, createPickingTaskSchema } from "@/lib/picking/schema";

const ids = {
  request: "71000000-0000-4000-8000-000000000001",
  product: "72000000-0000-4000-8000-000000000001",
  location: "73000000-0000-4000-8000-000000000001",
  item: "74000000-0000-4000-8000-000000000001",
};

describe("picking validation", () => {
  it("accepts a valid task payload and converts quantity", () => {
    const parsed = createPickingTaskSchema.parse({ request_id: ids.request, order_no: " ORD-001 ", assigned_to: "", items: [{ product_id: ids.product, location_id: ids.location, quantity: "2.5" }] });
    expect(parsed.order_no).toBe("ORD-001");
    expect(parsed.assigned_to).toBeNull();
    expect(parsed.items[0]?.quantity).toBe(2.5);
  });

  it("rejects duplicate products within an order", () => {
    const result = createPickingTaskSchema.safeParse({ request_id: ids.request, order_no: "ORD-001", assigned_to: "", items: [
      { product_id: ids.product, location_id: ids.location, quantity: 1 },
      { product_id: ids.product, location_id: "73000000-0000-4000-8000-000000000002", quantity: 1 },
    ] });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0]?.message).toMatch(/หนึ่งครั้ง/);
  });

  it("rejects zero and negative task quantities", () => {
    for (const quantity of [0, -1]) {
      expect(createPickingTaskSchema.safeParse({ request_id: ids.request, order_no: "ORD-001", assigned_to: "", items: [{ product_id: ids.product, location_id: ids.location, quantity }] }).success).toBe(false);
    }
  });

  it("requires explicit confirmation before stock deduction", () => {
    const result = confirmPickItemSchema.safeParse({ request_id: ids.request, item_id: ids.item, location_code: "A-01", product_code: "SKU-1", quantity: 1, confirmed: false });
    expect(result.success).toBe(false);
  });

  it("trims scanned bin and product codes", () => {
    const parsed = confirmPickItemSchema.parse({ request_id: ids.request, item_id: ids.item, location_code: " A-01 ", product_code: " 8850001 ", quantity: "1", confirmed: true });
    expect(parsed.location_code).toBe("A-01");
    expect(parsed.product_code).toBe("8850001");
    expect(parsed.quantity).toBe(1);
  });
});
