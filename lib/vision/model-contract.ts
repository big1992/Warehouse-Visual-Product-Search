export const VISUAL_SEARCH_MODEL = {
  name: "Xenova/clip-vit-base-patch32",
  revision: "d15189d7028b43f1d3e65039190477f6af591c2a",
  dimension: 512,
  quantization: "q8",
  preprocessingVersion: "product-image-webp-v1+clip-processor-v1",
} as const;

export const VISUAL_SEARCH_RESULT_COUNT = 5;
export const HIGH_SIMILARITY_THRESHOLD = 0.9;
export const MEDIUM_SIMILARITY_THRESHOLD = 0.75;

export type SimilarityLevel = "HIGH" | "MEDIUM" | "LOW";

export function similarityLevel(similarity: number): SimilarityLevel {
  if (similarity >= HIGH_SIMILARITY_THRESHOLD) return "HIGH";
  if (similarity >= MEDIUM_SIMILARITY_THRESHOLD) return "MEDIUM";
  return "LOW";
}

export function normalizeEmbedding(values: ArrayLike<number>, expectedDimension: number): number[] {
  if (values.length !== expectedDimension) {
    throw new Error(`โมเดลคืนเวกเตอร์ ${values.length} มิติ แต่ระบบคาดไว้ ${expectedDimension} มิติ`);
  }
  const vector = Array.from(values);
  const norm = Math.sqrt(vector.reduce((total, value) => total + value * value, 0));
  if (!Number.isFinite(norm) || norm <= 0) throw new Error("โมเดลคืนเวกเตอร์ที่ไม่สามารถใช้งานได้");
  return vector.map((value) => value / norm);
}

export function assertModelContract(model: {
  model_name: string;
  model_version: string;
  vector_dimension: number;
  preprocessing_version: string;
  quantization: string;
}) {
  if (
    model.model_name !== VISUAL_SEARCH_MODEL.name
    || model.model_version !== VISUAL_SEARCH_MODEL.revision
    || model.vector_dimension !== VISUAL_SEARCH_MODEL.dimension
    || model.preprocessing_version !== VISUAL_SEARCH_MODEL.preprocessingVersion
    || model.quantization !== VISUAL_SEARCH_MODEL.quantization
  ) {
    throw new Error("Model metadata ในฐานข้อมูลไม่ตรงกับ browser runtime กรุณา re-index ด้วย model ที่ active");
  }
}
