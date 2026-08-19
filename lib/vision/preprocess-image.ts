import {
  MAX_PRODUCT_IMAGE_BYTES,
  MAX_PRODUCT_IMAGE_DIMENSION,
  PRODUCT_IMAGE_MIME_TYPE,
} from "@/lib/products/schema";

const MAX_SOURCE_IMAGE_BYTES = 20 * 1024 * 1024;

export type PreprocessedImage = {
  file: File;
  width: number;
  height: number;
};

function outputDimensions(width: number, height: number) {
  const scale = Math.min(1, MAX_PRODUCT_IMAGE_DIMENSION / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function loadImage(file: File): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: "from-image" });
}

export async function preprocessImage(file: File): Promise<PreprocessedImage> {
  if (!file.type.startsWith("image/")) throw new Error("กรุณาเลือกไฟล์รูปภาพเท่านั้น");
  if (file.size > MAX_SOURCE_IMAGE_BYTES) throw new Error("ไฟล์ต้นฉบับต้องมีขนาดไม่เกิน 20 MB");

  const bitmap = await loadImage(file);
  const dimensions = outputDimensions(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = dimensions.width;
  canvas.height = dimensions.height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) {
    bitmap.close();
    throw new Error("อุปกรณ์นี้ไม่สามารถประมวลผลรูปภาพได้");
  }
  context.drawImage(bitmap, 0, 0, dimensions.width, dimensions.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, PRODUCT_IMAGE_MIME_TYPE, 0.85));
  if (!blob) throw new Error("ไม่สามารถแปลงรูปเป็น WebP ได้");
  if (blob.size > MAX_PRODUCT_IMAGE_BYTES) throw new Error("รูป WebP หลังประมวลผลยังมีขนาดเกิน 5 MB");

  const baseName = file.name.replace(/\.[^.]+$/, "") || "product-image";
  return {
    file: new File([blob], `${baseName}.webp`, { type: PRODUCT_IMAGE_MIME_TYPE }),
    ...dimensions,
  };
}

export const imagePreprocessingContract = {
  version: "product-image-webp-v1",
  maxDimension: MAX_PRODUCT_IMAGE_DIMENSION,
  mimeType: PRODUCT_IMAGE_MIME_TYPE,
  quality: 0.85,
} as const;
