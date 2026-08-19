import type { VisualSearchResult } from "@/lib/vision/search";

export type BenchmarkCaseResult = {
  fileName: string;
  expectedProductId: string;
  results: VisualSearchResult[];
  totalMs: number;
  embeddingMs: number;
  vectorSearchMs: number;
};

export function benchmarkMetrics(cases: BenchmarkCaseResult[]) {
  const total = cases.length;
  const hitAt = (count: number) => total === 0 ? 0 : cases.filter((item) => item.results.slice(0, count).some((result) => result.product_id === item.expectedProductId)).length / total;
  const average = (values: number[]) => values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    total,
    top1: hitAt(1),
    top3: hitAt(3),
    top5: hitAt(5),
    averageTotalMs: average(cases.map((item) => item.totalMs)),
    averageEmbeddingMs: average(cases.map((item) => item.embeddingMs)),
    averageVectorSearchMs: average(cases.map((item) => item.vectorSearchMs)),
  };
}
