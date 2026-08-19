import { describe, expect, it } from "vitest";
import { acceptPackingTaskSchema, confirmPackItemSchema, createPackingTaskSchema } from "@/lib/packing/schema";

const id = "11111111-1111-4111-8111-111111111111";

describe("packing schemas", () => {
  it("accepts a picked order task request", () => {
    expect(createPackingTaskSchema.parse({ request_id: id, order_id: id, assigned_to: "" }).assigned_to).toBeNull();
  });

  it("requires an order scan before acceptance", () => {
    expect(acceptPackingTaskSchema.safeParse({ task_id: id, order_no: " " }).success).toBe(false);
  });

  it("requires explicit confirmation and a positive quantity", () => {
    expect(confirmPackItemSchema.safeParse({ request_id: id, item_id: id, product_code: "PACK-A", quantity: 1, confirmed: true }).success).toBe(true);
    expect(confirmPackItemSchema.safeParse({ request_id: id, item_id: id, product_code: "PACK-A", quantity: 0, confirmed: false }).success).toBe(false);
  });
});
