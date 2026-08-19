export type ModelLoadProgress = {
  status: string;
  progress?: number;
  file?: string;
};

export interface ImageEmbeddingService {
  loadModel(onProgress?: (progress: ModelLoadProgress) => void): Promise<void>;
  generateEmbedding(image: Blob): Promise<number[]>;
}
