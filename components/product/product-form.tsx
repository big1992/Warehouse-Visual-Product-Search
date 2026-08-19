"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import type { ProductActionState } from "@/app/(protected)/products/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Product, ProductImage } from "@/lib/products/data";
import { PRODUCT_IMAGE_TYPES, validateProcessedImage } from "@/lib/products/schema";
import { createClient } from "@/lib/supabase/client";
import { preprocessImage } from "@/lib/vision/preprocess-image";

const imageTypeLabels = { FRONT: "ด้านหน้า", BACK: "ด้านหลัง", SIDE: "ด้านข้าง", TOP: "ด้านบน", PACKAGING: "บรรจุภัณฑ์", OTHER: "อื่น ๆ" };
type FormAction = (state: ProductActionState, formData: FormData) => Promise<ProductActionState>;
type PendingImage = { file: File; preview: string; type: (typeof PRODUCT_IMAGE_TYPES)[number] };

export function ProductForm({ action, product, existingImages = [] }: { action: FormAction; product?: Product; existingImages?: ProductImage[] }) {
  const [state, formAction, pending] = useActionState(action, {});
  const router = useRouter();
  const [images, setImages] = useState<PendingImage[]>([]);
  const [processing, setProcessing] = useState(false);
  const [imageError, setImageError] = useState<string>();
  const uploadStartedFor = useRef<string | undefined>(undefined);
  const currentImages = useRef(images);

  useEffect(() => { currentImages.current = images; }, [images]);
  useEffect(() => () => currentImages.current.forEach(({ preview }) => URL.revokeObjectURL(preview)), []);

  useEffect(() => {
    if (!state.saved || !state.productId || !state.submissionId || uploadStartedFor.current === state.submissionId) return;
    uploadStartedFor.current = state.submissionId;
    const productId = state.productId;
    const upload = async () => {
      setProcessing(true);
      const supabase = createClient();
      const hasExistingPrimary = existingImages.some((image) => image.is_primary);
      const selectedPrimary = Number(document.querySelector<HTMLInputElement>('input[name="primary_index"]:checked')?.value ?? 0);
      for (const [index, image] of images.entries()) {
        const validationError = validateProcessedImage(image.file);
        if (validationError) { setImageError(validationError); setProcessing(false); return; }
        const imageId = crypto.randomUUID();
        const storagePath = `${productId}/${imageId}.webp`;
        const storageResult = await supabase.storage.from("product-images").upload(storagePath, image.file, { contentType: "image/webp", cacheControl: "3600", upsert: false });
        if (storageResult.error) { setImageError(`บันทึกสินค้าแล้ว แต่อัปโหลดรูปที่ ${index + 1} ไม่สำเร็จ`); setProcessing(false); return; }
        const metadataResult = await supabase.from("product_images").insert({ id: imageId, product_id: productId, storage_path: storagePath, image_type: image.type, is_primary: !hasExistingPrimary && selectedPrimary === index });
        if (metadataResult.error) {
          await supabase.storage.from("product-images").remove([storagePath]);
          setImageError(`บันทึกสินค้าแล้ว แต่บันทึกข้อมูลรูปที่ ${index + 1} ไม่สำเร็จ`); setProcessing(false); return;
        }
      }
      router.push(`/products/${productId}`);
      router.refresh();
    };
    void upload();
  }, [existingImages, images, router, state.productId, state.saved, state.submissionId]);

  async function handleImages(files: FileList | null) {
    if (!files?.length) return;
    if (images.length + files.length > 10) return setImageError("อัปโหลดได้ไม่เกิน 10 รูปต่อครั้ง");
    setProcessing(true); setImageError(undefined);
    try {
      const processed = await Promise.all([...files].map(preprocessImage));
      setImages((current) => [...current, ...processed.map(({ file }) => ({ file, preview: URL.createObjectURL(file), type: "OTHER" as const }))]);
    } catch (error) {
      setImageError(error instanceof Error ? error.message : "ประมวลผลรูปภาพไม่สำเร็จ");
    } finally { setProcessing(false); }
  }

  function removePendingImage(index: number) {
    setImages((current) => {
      URL.revokeObjectURL(current[index].preview);
      return current.filter((_, itemIndex) => itemIndex !== index);
    });
  }

  return (
    <form action={formAction} className="space-y-6">
      <Card>
        <CardHeader><CardTitle>ข้อมูลสินค้า</CardTitle></CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field label="SKU" name="sku" required defaultValue={product?.sku} placeholder="เช่น ABC-001" />
          <Field label="Barcode" name="barcode" defaultValue={product?.barcode ?? ""} placeholder="เว้นว่างได้" />
          <div className="sm:col-span-2"><Field label="ชื่อสินค้า" name="name" required defaultValue={product?.name} /></div>
          <div className="space-y-2 sm:col-span-2"><Label htmlFor="description">รายละเอียด</Label><Textarea id="description" name="description" defaultValue={product?.description ?? ""} rows={4} /></div>
          <Field label="แบรนด์" name="brand" defaultValue={product?.brand ?? ""} />
          <Field label="หมวดหมู่" name="category" defaultValue={product?.category ?? ""} />
          <Field label="รุ่น" name="model" defaultValue={product?.model ?? ""} />
          <Field label="สี" name="color" defaultValue={product?.color ?? ""} />
          <Field label="ขนาด" name="size" defaultValue={product?.size ?? ""} />
          <Field label="หน่วย" name="unit" required defaultValue={product?.unit ?? "PCS"} />
          <Field label="น้ำหนัก" name="weight" type="number" defaultValue={product?.weight ?? ""} step="0.001" min="0" />
          <div className="flex items-center gap-3 pt-7"><Checkbox id="is_active" name="is_active" defaultChecked={product?.is_active ?? true} /><Label htmlFor="is_active">เปิดใช้งานสินค้า</Label></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>รูปสินค้า</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {existingImages.length ? <p className="text-sm text-muted-foreground">มีรูปเดิม {existingImages.length} รูป จัดการรูปเดิมได้จากหน้ารายละเอียดสินค้า</p> : null}
          <Label htmlFor="source-images" className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-center hover:bg-muted/40">
            {processing ? <LoaderCircle className="size-6 animate-spin" /> : <ImagePlus className="size-6" />}
            <span className="font-medium">เลือกรูปสินค้า</span>
            <span className="text-xs text-muted-foreground">ระบบจะหมุนรูปให้ถูกทิศ ย่อไม่เกิน 1024px และแปลงเป็น WebP</span>
          </Label>
          <input id="source-images" type="file" accept="image/*" multiple className="sr-only" disabled={processing || pending} onChange={(event) => { void handleImages(event.target.files); event.target.value = ""; }} />
          {images.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{images.map((image, index) => (
            <div key={image.preview} className="space-y-3 rounded-lg border p-3">
              <Image src={image.preview} alt={`รูปใหม่ ${index + 1}`} width={512} height={512} unoptimized className="aspect-square w-full rounded-md object-cover" />
              <Select value={image.type} onValueChange={(value) => setImages((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, type: value as PendingImage["type"] } : item))}>
                <SelectTrigger aria-label={`ประเภทรูป ${index + 1}`}><SelectValue /></SelectTrigger>
                <SelectContent>{PRODUCT_IMAGE_TYPES.map((type) => <SelectItem key={type} value={type}>{imageTypeLabels[type]}</SelectItem>)}</SelectContent>
              </Select>
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-sm"><input type="radio" name="primary_index" value={index} defaultChecked={index === 0} /> รูปหลัก</label>
                <Button type="button" size="icon" variant="ghost" aria-label={`ลบรูปใหม่ ${index + 1}`} onClick={() => removePendingImage(index)}><X /></Button>
              </div>
            </div>
          ))}</div> : null}
          {imageError ? <Alert variant="destructive"><AlertTitle>รูปภาพไม่ถูกต้อง</AlertTitle><AlertDescription>{imageError}</AlertDescription></Alert> : null}
        </CardContent>
      </Card>

      {state.error || imageError ? <Alert variant="destructive"><AlertTitle>บันทึกไม่สมบูรณ์</AlertTitle><AlertDescription>{state.error || imageError}{state.productId ? <> <Link className="underline" href={`/products/${state.productId}`}>เปิดสินค้าที่บันทึกแล้ว</Link></> : null}</AlertDescription></Alert> : null}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button asChild type="button" variant="outline"><Link href={product ? `/products/${product.id}` : "/products"}>ยกเลิก</Link></Button>
        <Button type="submit" disabled={pending || processing}>{pending ? <><LoaderCircle className="animate-spin" /> กำลังบันทึก</> : product ? "บันทึกการแก้ไข" : "เพิ่มสินค้า"}</Button>
      </div>
    </form>
  );
}

function Field({ label, name, ...props }: { label: string; name: string } & React.ComponentProps<typeof Input>) {
  return <div className="space-y-2"><Label htmlFor={name}>{label}</Label><Input id={name} name={name} {...props} /></div>;
}
