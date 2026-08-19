import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { imagePreprocessingContract } from "@/lib/vision/preprocess-image";
import { parseProductFormData, validateProcessedImage } from "@/lib/products/schema";

describe("Phase 2 product validation", () => {
  it("normalizes SKU and blank optional values", () => {
    const form = new FormData();
    form.set("sku", "  sku-01 "); form.set("barcode", " "); form.set("name", " Sample ");
    form.set("description", ""); form.set("brand", ""); form.set("category", ""); form.set("model", "");
    form.set("color", ""); form.set("size", ""); form.set("unit", " pcs "); form.set("weight", ""); form.set("is_active", "on");
    const result = parseProductFormData(form);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data).toMatchObject({ sku: "SKU-01", barcode: null, name: "Sample", unit: "PCS", weight: null, is_active: true });
  });

  it("rejects negative weight", () => {
    const form = new FormData();
    form.set("sku", "SKU"); form.set("name", "Product"); form.set("unit", "PCS"); form.set("weight", "-1");
    expect(parseProductFormData(form).success).toBe(false);
  });

  it("accepts only non-empty WebP files up to 5 MB", () => {
    expect(validateProcessedImage(new File(["webp"], "image.webp", { type: "image/webp" }))).toBeNull();
    expect(validateProcessedImage(new File(["jpeg"], "image.jpg", { type: "image/jpeg" }))).toContain("WebP");
    expect(validateProcessedImage(new File([], "empty.webp", { type: "image/webp" }))).toContain("ว่างเปล่า");
  });

  it("locks the shared preprocessing contract", () => {
    expect(imagePreprocessingContract).toEqual({ version: "product-image-webp-v1", maxDimension: 1024, mimeType: "image/webp", quality: 0.85 });
  });
});

describe("Phase 2 database security", () => {
  const migration = readFileSync(resolve(import.meta.dirname, "../supabase/migrations/20260818155249_phase_2_product_master.sql"), "utf8").toLowerCase();
  const browserClient = readFileSync(resolve(import.meta.dirname, "../lib/supabase/client.ts"), "utf8");

  it("enables RLS and explicitly grants only intended client operations", () => {
    expect(migration).toContain("alter table public.products enable row level security");
    expect(migration).toContain("alter table public.product_images enable row level security");
    expect(migration).not.toContain("grant delete on table public.products");
  });

  it("keeps the product bucket private and constrains image paths", () => {
    expect(migration).toContain("values ('product-images', 'product-images', false, 5242880");
    expect(migration).toContain("product_images_path_matches_row");
    expect(migration).toContain("storage.foldername(storage.objects.name)");
  });

  it("does not expose the service role key to the browser", () => {
    expect(browserClient).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
  });
});
