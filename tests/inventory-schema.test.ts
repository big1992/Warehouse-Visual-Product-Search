import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { adjustmentSchema, locationSchema, receiveSchema, transferSchema, warehouseSchema } from "@/lib/inventory/schema";

describe("Phase 3 inventory input validation", () => {
  const ids = {
    product_id: "32000000-0000-4000-8000-000000000001",
    location_id: "34000000-0000-4000-8000-000000000001",
    request_id: "35000000-0000-4000-8000-000000000001",
  };

  it("normalizes warehouse and location codes", () => {
    expect(warehouseSchema.parse({ code: " main ", name: " Main " })).toEqual({ code: "MAIN", name: "Main" });
    expect(locationSchema.parse({ warehouse_id: ids.location_id, location_code: " a-01 ", zone: "", rack: "", shelf: "", bin: "" })).toMatchObject({ location_code: "A-01", zone: null });
  });

  it("requires positive receive quantity and explicit confirmation", () => {
    expect(receiveSchema.safeParse({ ...ids, quantity: 1, note: "", confirmed: true }).success).toBe(true);
    expect(receiveSchema.safeParse({ ...ids, quantity: -1, note: "", confirmed: true }).success).toBe(false);
    expect(receiveSchema.safeParse({ ...ids, quantity: 1, note: "", confirmed: false }).success).toBe(false);
  });

  it("requires a non-zero adjustment and a reason", () => {
    expect(adjustmentSchema.safeParse({ ...ids, quantity_delta: -2, note: "count", confirmed: true }).success).toBe(true);
    expect(adjustmentSchema.safeParse({ ...ids, quantity_delta: 0, note: "count", confirmed: true }).success).toBe(false);
    expect(adjustmentSchema.safeParse({ ...ids, quantity_delta: 2, note: "", confirmed: true }).success).toBe(false);
  });

  it("rejects transfers to the same location", () => {
    const input = { product_id: ids.product_id, source_location_id: ids.location_id, destination_location_id: ids.location_id, quantity: 1, request_id: ids.request_id, note: "", confirmed: true };
    expect(transferSchema.safeParse(input).success).toBe(false);
  });
});

describe("Phase 3 database integrity contract", () => {
  const migration = readFileSync(resolve(import.meta.dirname, "../supabase/migrations/20260818161700_phase_3_warehouse_inventory.sql"), "utf8").toLowerCase();

  it("prohibits direct balance and ledger writes while exposing controlled RPCs", () => {
    expect(migration).toContain("revoke all on table public.inventory from anon, authenticated");
    expect(migration).toContain("revoke all on table public.inventory_transactions from anon, authenticated");
    expect(migration).toContain("grant execute on function public.receive_stock");
    expect(migration).toContain("inventory_transactions_immutable");
  });

  it("locks transfer rows in stable order and enforces idempotency", () => {
    expect(migration).toContain("pg_advisory_xact_lock");
    expect(migration).toMatch(/order by i\.location_id\s+for update/);
    expect(migration).toContain("inventory_tx_idempotency_idx");
  });

  it("enforces non-negative balance and signed ledger quantities", () => {
    expect(migration).toContain("inventory_non_negative check (quantity >= 0)");
    expect(migration).toContain("inventory_transactions_sign_check");
  });
});
