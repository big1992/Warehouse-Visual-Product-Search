import { describe, expect, it } from "vitest";
import { normalizeBarcode } from "@/lib/barcode/detector";
import { nextSearchStep } from "@/lib/barcode/search";

describe("barcode-first search contract", () => {
  it("normalizes whitespace without changing the barcode payload", () => {
    expect(normalizeBarcode("  8851234567890  ")).toBe("8851234567890");
    expect(normalizeBarcode("SKU-ABC-001")).toBe("SKU-ABC-001");
  });

  it("rejects empty and oversized barcode values", () => {
    expect(() => normalizeBarcode("   ")).toThrow(/1–100/);
    expect(() => normalizeBarcode("x".repeat(101))).toThrow(/1–100/);
  });

  it("returns an exact result when the decoded barcode exists", () => {
    expect(nextSearchStep("8851234567890", true)).toBe("RESULT");
  });

  it("falls back to visual search when barcode decoding fails", () => {
    expect(nextSearchStep(null, false)).toBe("VISUAL");
  });

  it("falls back to visual search when a decoded barcode is unknown", () => {
    expect(nextSearchStep("UNKNOWN", false)).toBe("VISUAL");
  });
});
