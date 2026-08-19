"use client";

import { preprocessImage } from "@/lib/vision/preprocess-image";
import { getImageEmbeddingService } from "@/lib/vision/transformers-image-embedding-service";
import { createClient } from "@/lib/supabase/client";
import type { ModelLoadProgress } from "@/lib/vision/embedding-service";
import type { ActiveEmbeddingModel, VisualSearchResult } from "@/lib/vision/search";
import { requireCompatibleModel } from "@/lib/vision/search";
import { VISUAL_SEARCH_RESULT_COUNT } from "@/lib/vision/model-contract";

export type VisualSearchTiming = {
  preprocessingMs: number;
  modelAndEmbeddingMs: number;
  vectorSearchMs: number;
  totalMs: number;
};

export async function searchVisualProducts(
  file: File,
  model: ActiveEmbeddingModel,
  onProgress?: (progress: ModelLoadProgress) => void,
): Promise<{ processed: File; results: VisualSearchResult[]; timing: VisualSearchTiming }> {
  requireCompatibleModel(model);
  const totalStarted = performance.now();
  const preprocessingStarted = performance.now();
  const processed = await preprocessImage(file);
  const preprocessingMs = performance.now() - preprocessingStarted;

  const embeddingStarted = performance.now();
  const service = getImageEmbeddingService();
  await service.loadModel(onProgress);
  const embedding = await service.generateEmbedding(processed.file);
  const modelAndEmbeddingMs = performance.now() - embeddingStarted;

  const searchStarted = performance.now();
  const result = await createClient().rpc("match_product_images", {
    p_query_embedding: embedding,
    p_embedding_model_id: model.id,
    p_match_threshold: 0,
    p_match_count: VISUAL_SEARCH_RESULT_COUNT,
  });
  if (result.error) throw new Error("ค้นหาเวกเตอร์ไม่สำเร็จ กรุณาตรวจการเชื่อมต่อ Supabase");
  const vectorSearchMs = performance.now() - searchStarted;

  return {
    processed: processed.file,
    results: result.data,
    timing: {
      preprocessingMs,
      modelAndEmbeddingMs,
      vectorSearchMs,
      totalMs: performance.now() - totalStarted,
    },
  };
}

export async function searchVisualProductsLogged(
  file: File,
  model: ActiveEmbeddingModel,
  searchId: string,
  parentSearchId: string | null,
  onProgress?: (progress: ModelLoadProgress) => void,
): Promise<{ processed: File; results: VisualSearchResult[]; timing: VisualSearchTiming }> {
  requireCompatibleModel(model);
  const totalStarted = performance.now();
  const preprocessingStarted = performance.now();
  const processed = await preprocessImage(file);
  const preprocessingMs = performance.now() - preprocessingStarted;
  const embeddingStarted = performance.now();
  const service = getImageEmbeddingService();
  await service.loadModel(onProgress);
  const embedding = await service.generateEmbedding(processed.file);
  const modelAndEmbeddingMs = performance.now() - embeddingStarted;
  const searchStarted = performance.now();
  const result = await createClient().rpc("search_and_log_product_images", {
    p_search_id: searchId,
    p_query_embedding: embedding,
    p_embedding_model_id: model.id,
    p_preprocessing_ms: Math.round(preprocessingMs),
    p_embedding_ms: Math.round(modelAndEmbeddingMs),
    p_parent_search_id: parentSearchId,
    p_match_threshold: 0,
    p_match_count: VISUAL_SEARCH_RESULT_COUNT,
  });
  if (result.error) throw new Error("ค้นหาเวกเตอร์ไม่สำเร็จ กรุณาตรวจการเชื่อมต่อ Supabase");
  const vectorSearchMs = performance.now() - searchStarted;
  return { processed: processed.file, results: result.data, timing: { preprocessingMs, modelAndEmbeddingMs, vectorSearchMs, totalMs: performance.now() - totalStarted } };
}

export async function indexProductImage(
  productId: string,
  imageId: string,
  model: ActiveEmbeddingModel,
  onProgress?: (progress: ModelLoadProgress) => void,
) {
  requireCompatibleModel(model);
  const response = await fetch(`/product-images/${imageId}`, { cache: "no-store" });
  if (!response.ok) throw new Error("ดาวน์โหลดรูปอ้างอิงไม่สำเร็จ");
  const image = await response.blob();
  const service = getImageEmbeddingService();
  await service.loadModel(onProgress);
  const embedding = await service.generateEmbedding(image);
  const result = await createClient().rpc("upsert_product_image_embedding", {
    p_product_id: productId,
    p_image_id: imageId,
    p_embedding_model_id: model.id,
    p_embedding: embedding,
  });
  if (result.error) throw new Error("บันทึก embedding ไม่สำเร็จ กรุณาตรวจสิทธิ์และ model version");
  return result.data[0];
}
