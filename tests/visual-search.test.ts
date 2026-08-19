import { describe, expect, it } from "vitest";
import { benchmarkMetrics } from "@/lib/vision/benchmark";
import { assertModelContract, normalizeEmbedding, similarityLevel, VISUAL_SEARCH_MODEL } from "@/lib/vision/model-contract";
import { summarizeSearch, type VisualSearchResult } from "@/lib/vision/search";

function result(productId: string, similarity: number): VisualSearchResult {
  return { product_id: productId, sku: productId, name: productId, primary_image_id: null, matched_image_id: crypto.randomUUID(), similarity };
}

describe("visual search contracts", () => {
  it("normalizes exactly 512 model outputs", () => {
    const values = new Float32Array(512);
    values[0] = 3;
    values[1] = 4;
    const normalized = normalizeEmbedding(values, 512);
    expect(normalized).toHaveLength(512);
    expect(normalized[0]).toBeCloseTo(0.6);
    expect(normalized[1]).toBeCloseTo(0.8);
  });

  it("rejects wrong dimensions and zero vectors", () => {
    expect(() => normalizeEmbedding([1, 2, 3], 512)).toThrow(/3 มิติ/);
    expect(() => normalizeEmbedding(new Float32Array(512), 512)).toThrow(/ไม่สามารถใช้งาน/);
  });

  it("rejects mismatched model metadata", () => {
    expect(() => assertModelContract({
      model_name: VISUAL_SEARCH_MODEL.name,
      model_version: "different-revision",
      vector_dimension: 512,
      preprocessing_version: VISUAL_SEARCH_MODEL.preprocessingVersion,
      quantization: "q8",
    })).toThrow(/ไม่ตรงกับ browser runtime/);
  });

  it("uses the documented similarity thresholds", () => {
    expect(similarityLevel(0.9)).toBe("HIGH");
    expect(similarityLevel(0.75)).toBe("MEDIUM");
    expect(similarityLevel(0.7499)).toBe("LOW");
  });

  it("marks low top results as possible matches instead of confirmation", () => {
    const summary = summarizeSearch([result("A", 0.7), result("B", 0.6)]);
    expect(summary.hasConfidentMatch).toBe(false);
    expect(summary.results.map((item) => item.level)).toEqual(["LOW", "LOW"]);
  });

  it("computes Top-1, Top-3, and Top-5 benchmark hit rates", () => {
    const metrics = benchmarkMetrics([
      { fileName: "one.webp", expectedProductId: "A", results: [result("A", 0.9)], totalMs: 100, embeddingMs: 70, vectorSearchMs: 10 },
      { fileName: "two.webp", expectedProductId: "B", results: [result("A", 0.9), result("C", 0.8), result("B", 0.7)], totalMs: 200, embeddingMs: 140, vectorSearchMs: 20 },
      { fileName: "three.webp", expectedProductId: "D", results: [result("A", 0.9)], totalMs: 300, embeddingMs: 210, vectorSearchMs: 30 },
    ]);
    expect(metrics.top1).toBeCloseTo(1 / 3);
    expect(metrics.top3).toBeCloseTo(2 / 3);
    expect(metrics.top5).toBeCloseTo(2 / 3);
    expect(metrics.averageTotalMs).toBe(200);
  });
});
