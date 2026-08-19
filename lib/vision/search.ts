import type { Database } from "@/lib/database.types";
import { assertModelContract, similarityLevel } from "@/lib/vision/model-contract";

export type ActiveEmbeddingModel = Database["public"]["Functions"]["get_active_embedding_model"]["Returns"][number];
export type VisualSearchResult = Database["public"]["Functions"]["match_product_images"]["Returns"][number];

export function requireCompatibleModel(model: ActiveEmbeddingModel | null | undefined): ActiveEmbeddingModel {
  if (!model) throw new Error("ยังไม่มี Visual Search model ที่ active");
  assertModelContract(model);
  return model;
}

export function summarizeSearch(results: VisualSearchResult[]) {
  const top = results[0];
  return {
    hasConfidentMatch: Boolean(top && similarityLevel(top.similarity) !== "LOW"),
    topSimilarity: top?.similarity ?? null,
    results: results.map((result) => ({ ...result, level: similarityLevel(result.similarity) })),
  };
}
