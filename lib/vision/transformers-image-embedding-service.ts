"use client";

import type { ImageEmbeddingService, ModelLoadProgress } from "@/lib/vision/embedding-service";
import { normalizeEmbedding, VISUAL_SEARCH_MODEL } from "@/lib/vision/model-contract";

type Generate = (image: Blob) => Promise<number[]>;

function progressEvent(value: unknown): ModelLoadProgress {
  if (!value || typeof value !== "object") return { status: "loading" };
  const record = value as Record<string, unknown>;
  return {
    status: typeof record.status === "string" ? record.status : "loading",
    progress: typeof record.progress === "number" ? record.progress : undefined,
    file: typeof record.file === "string" ? record.file : undefined,
  };
}

export class TransformersImageEmbeddingService implements ImageEmbeddingService {
  private loadPromise?: Promise<void>;
  private generate?: Generate;

  loadModel(onProgress?: (progress: ModelLoadProgress) => void) {
    if (this.generate) return Promise.resolve();
    if (!this.loadPromise) {
      this.loadPromise = this.initialize(onProgress).catch((error: unknown) => {
        this.loadPromise = undefined;
        throw error;
      });
    }
    return this.loadPromise;
  }

  private async initialize(onProgress?: (progress: ModelLoadProgress) => void) {
    if (typeof window === "undefined" || typeof WebAssembly === "undefined") {
      throw new Error("อุปกรณ์นี้ไม่รองรับ WebAssembly สำหรับประมวลผล Visual Search");
    }

    const { AutoProcessor, CLIPVisionModelWithProjection, RawImage } = await import("@huggingface/transformers");
    const options = {
      revision: VISUAL_SEARCH_MODEL.revision,
      progress_callback: (value: unknown) => onProgress?.(progressEvent(value)),
    };
    const [processor, model] = await Promise.all([
      AutoProcessor.from_pretrained(VISUAL_SEARCH_MODEL.name, options),
      CLIPVisionModelWithProjection.from_pretrained(VISUAL_SEARCH_MODEL.name, {
        ...options,
        dtype: VISUAL_SEARCH_MODEL.quantization,
      }),
    ]);

    this.generate = async (image: Blob) => {
      const rawImage = await RawImage.fromBlob(image);
      const inputs = await processor(rawImage);
      const output = await model(inputs);
      return normalizeEmbedding(output.image_embeds.data, VISUAL_SEARCH_MODEL.dimension);
    };
  }

  async generateEmbedding(image: Blob) {
    await this.loadModel();
    if (!this.generate) throw new Error("ยังโหลดโมเดลไม่สำเร็จ");
    return this.generate(image);
  }
}

let sharedService: TransformersImageEmbeddingService | undefined;

export function getImageEmbeddingService(): ImageEmbeddingService {
  sharedService ??= new TransformersImageEmbeddingService();
  return sharedService;
}
