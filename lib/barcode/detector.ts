type DetectedBarcode = { rawValue: string };
type NativeBarcodeDetector = { detect(source: ImageBitmapSource): Promise<DetectedBarcode[]> };
type NativeBarcodeDetectorConstructor = new (options?: { formats?: string[] }) => NativeBarcodeDetector;

function nativeDetectorConstructor() {
  return (globalThis as typeof globalThis & { BarcodeDetector?: NativeBarcodeDetectorConstructor }).BarcodeDetector;
}

export function normalizeBarcode(value: string) {
  const normalized = value.trim();
  if (!normalized || normalized.length > 100) throw new Error("Barcode ต้องมีความยาว 1–100 ตัวอักษร");
  return normalized;
}

export async function detectBarcodeFromImage(file: Blob): Promise<string | null> {
  const NativeDetector = nativeDetectorConstructor();
  if (NativeDetector) {
    const bitmap = await createImageBitmap(file);
    try {
      const [result] = await new NativeDetector().detect(bitmap);
      return result?.rawValue ? normalizeBarcode(result.rawValue) : null;
    } finally {
      bitmap.close();
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const { BrowserMultiFormatReader } = await import("@zxing/browser");
    const result = await new BrowserMultiFormatReader().decodeFromImageUrl(objectUrl);
    return normalizeBarcode(result.getText());
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function hasNativeBarcodeDetector() {
  return Boolean(nativeDetectorConstructor());
}
