"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Barcode, Check, ImagePlus, LoaderCircle, Search, ShieldCheck, TriangleAlert, Upload } from "lucide-react";
import { CameraCapture } from "@/components/visual-search/camera-capture";
import { ProductImage } from "@/components/product/product-image";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { detectBarcodeFromImage } from "@/lib/barcode/detector";
import { confirmSearchProduct, lookupBarcode } from "@/lib/barcode/search";
import { searchVisualProductsLogged, type VisualSearchTiming } from "@/lib/vision/browser-search";
import { similarityLevel } from "@/lib/vision/model-contract";
import type { ActiveEmbeddingModel, VisualSearchResult } from "@/lib/vision/search";
import { summarizeSearch } from "@/lib/vision/search";

type ExactResult = { product_id: string; sku: string; name: string; primary_image_id: string | null; similarity?: never };
type SearchResult = ExactResult | VisualSearchResult;
type Status = "idle" | "barcode" | "visual" | "done" | "confirming" | "confirmed" | "error";
const levelLabels = { HIGH: "คล้ายมาก", MEDIUM: "คล้ายปานกลาง", LOW: "ความคล้ายต่ำ" } as const;

export function VisualSearchPanel({ model }: { model: ActiveEmbeddingModel }) {
  const [preview, setPreview] = useState<string>();
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchId, setSearchId] = useState<string>();
  const [barcode, setBarcode] = useState<string>();
  const [timing, setTiming] = useState<VisualSearchTiming>();
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState<string>();
  const [progress, setProgress] = useState<number>();
  const [confirmedProductId, setConfirmedProductId] = useState<string>();
  const [manualBarcode, setManualBarcode] = useState("");

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function resetForFile(file: File) {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setResults([]);
    setTiming(undefined);
    setMessage(undefined);
    setBarcode(undefined);
    setConfirmedProductId(undefined);
    setProgress(undefined);
  }

  async function runVisual(file: File, parentSearchId: string | null) {
    const visualSearchId = crypto.randomUUID();
    setSearchId(visualSearchId);
    setStatus("visual");
    setMessage(parentSearchId ? "ไม่พบ Barcode ในฐานข้อมูล กำลังค้นหาจากภาพต่อ" : "อ่าน Barcode ไม่ได้ กำลังค้นหาจากภาพ");
    const output = await searchVisualProductsLogged(file, model, visualSearchId, parentSearchId, (event) => {
      if (event.progress !== undefined) setProgress(Math.round(event.progress));
      setMessage(event.file ? `กำลังโหลด ${event.file}` : "กำลังโหลด Visual Search model");
    });
    setResults(output.results);
    setTiming(output.timing);
    setStatus("done");
    setMessage(undefined);
  }

  async function runBarcodeThenFallback(barcodeValue: string, file: File) {
    const barcodeSearchId = crypto.randomUUID();
    setBarcode(barcodeValue);
    setStatus("barcode");
    setMessage(`พบ Barcode ${barcodeValue} กำลังค้นหาแบบตรงกัน`);
    const exact = await lookupBarcode(barcodeSearchId, barcodeValue);
    if (exact.found && exact.product_id && exact.sku && exact.name) {
      setSearchId(barcodeSearchId);
      setResults([{ product_id: exact.product_id, sku: exact.sku, name: exact.name, primary_image_id: exact.primary_image_id }]);
      setStatus("done");
      setMessage(undefined);
      return;
    }
    await runVisual(file, barcodeSearchId);
  }

  async function processImage(file: File, detectedBarcode?: string) {
    resetForFile(file);
    setStatus("barcode");
    setMessage("กำลังตรวจ Barcode ในภาพก่อน");
    try {
      const value = detectedBarcode ?? await detectBarcodeFromImage(file);
      if (value) await runBarcodeThenFallback(value, file);
      else await runVisual(file, null);
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "ค้นหาสินค้าไม่สำเร็จ");
    }
  }

  async function searchManualBarcode() {
    const value = manualBarcode.trim();
    if (!value) return;
    const barcodeSearchId = crypto.randomUUID();
    setResults([]);
    setTiming(undefined);
    setConfirmedProductId(undefined);
    setBarcode(value);
    setStatus("barcode");
    setMessage(`กำลังค้นหา Barcode ${value}`);
    try {
      const exact = await lookupBarcode(barcodeSearchId, value);
      if (exact.found && exact.product_id && exact.sku && exact.name) {
        setSearchId(barcodeSearchId);
        setResults([{ product_id: exact.product_id, sku: exact.sku, name: exact.name, primary_image_id: exact.primary_image_id }]);
        setStatus("done");
        setMessage(undefined);
      } else {
        setStatus("error");
        setMessage("ไม่พบ Barcode นี้ กรุณาถ่ายหรืออัปโหลดรูปเพื่อค้นหาจากภาพต่อ");
      }
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "ค้นหา Barcode ไม่สำเร็จ");
    }
  }

  async function confirm(productId: string) {
    if (!searchId) return;
    setStatus("confirming");
    setMessage(undefined);
    try {
      await confirmSearchProduct(searchId, productId);
      setConfirmedProductId(productId);
      setStatus("confirmed");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "ยืนยันสินค้าไม่สำเร็จ");
    }
  }

  const visualResults = results.filter((item): item is VisualSearchResult => item.similarity !== undefined);
  const summary = summarizeSearch(visualResults);
  const busy = status === "barcode" || status === "visual" || status === "confirming";

  return <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
    <Card className="h-fit">
      <CardHeader><CardTitle className="flex items-center gap-2"><Barcode className="size-5" /> Barcode first</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <CameraCapture disabled={busy} onBarcode={(value, frame) => { void processImage(frame, value); }} onCapture={(frame) => { void processImage(frame); }} />
        <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />หรือเลือกรูป<span className="h-px flex-1 bg-border" /></div>
        <Label htmlFor="visual-query" className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border border-dashed p-3 text-center hover:bg-muted/40">
          {preview ? <Image src={preview} alt="รูปสำหรับค้นหา" width={512} height={512} unoptimized className="max-h-44 w-full rounded-md object-contain" /> : <><ImagePlus className="size-7" /><span className="font-medium">อัปโหลดรูปสินค้า / Barcode</span><span className="text-xs text-muted-foreground">ระบบอ่าน Barcode ก่อน แล้วจึงใช้ Visual Search</span></>}
        </Label>
        <input id="visual-query" className="sr-only" type="file" accept="image/*" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void processImage(file); event.target.value = ""; }} />
        <Button asChild variant="outline" className="h-10 w-full"><Label htmlFor="visual-query" className="cursor-pointer"><Upload /> เลือกรูปจากเครื่อง</Label></Button>
        <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); void searchManualBarcode(); }}>
          <Label htmlFor="manual-barcode">หรือกรอก Barcode</Label>
          <div className="flex gap-2"><Input id="manual-barcode" value={manualBarcode} maxLength={100} autoComplete="off" placeholder="สแกนด้วยเครื่องอ่านหรือพิมพ์" disabled={busy} onChange={(event) => setManualBarcode(event.target.value)} /><Button type="submit" disabled={busy || !manualBarcode.trim()}><Barcode /> ค้นหา</Button></div>
        </form>
        <Alert><ShieldCheck /><AlertDescription>รูป query ประมวลผลบนอุปกรณ์และไม่ถูกอัปโหลดเก็บใน Storage การเลือกสินค้าต้องกดยืนยันทุกครั้ง</AlertDescription></Alert>
        {barcode ? <p className="break-all text-xs"><span className="text-muted-foreground">Barcode:</span> <span className="font-mono">{barcode}</span></p> : null}
        {message ? <Alert variant={status === "error" ? "destructive" : "default"}>{busy ? <LoaderCircle className="animate-spin" /> : null}<AlertDescription className="break-all">{message}{progress === undefined ? "" : ` ${progress}%`}</AlertDescription></Alert> : null}
      </CardContent>
    </Card>

    <div className="space-y-4" aria-live="polite">
      {status === "idle" ? <Card><CardContent className="flex min-h-64 flex-col items-center justify-center gap-3 text-center text-muted-foreground"><Search className="size-9" /><p className="font-medium text-foreground">สแกน Barcode หรือถ่ายรูปสินค้า</p><p className="max-w-md text-sm">ถ้าอ่าน Barcode ไม่ได้หรือไม่พบ ระบบจะค้นหา Candidate SKU จากภาพให้อัตโนมัติ</p></CardContent></Card> : null}
      {status === "done" && !results.length ? <Alert><TriangleAlert /><AlertTitle>ไม่พบ Possible Results</AlertTitle><AlertDescription>ไม่พบ Barcode ที่ตรงกันและยังไม่มี Candidate จากภาพ กรุณาลองถ่ายใหม่ให้สินค้าอยู่กลางภาพและมีแสงเพียงพอ</AlertDescription></Alert> : null}
      {status === "done" && visualResults.length > 0 && !summary.hasConfidentMatch ? <Alert><TriangleAlert /><AlertTitle>ไม่พบผลที่มั่นใจ</AlertTitle><AlertDescription>ผลด้านล่างเป็น Possible Results เท่านั้น กรุณาตรวจรูปและรายละเอียดก่อนยืนยัน</AlertDescription></Alert> : null}
      {status === "confirmed" ? <Alert><Check /><AlertTitle>ยืนยันสินค้าแล้ว</AlertTitle><AlertDescription>ระบบบันทึกการยืนยันเรียบร้อย คุณสามารถเปิดหน้าสินค้าเพื่อตรวจรายละเอียดต่อได้</AlertDescription></Alert> : null}
      {results.map((result, index) => {
        const similarity = result.similarity;
        const isVisual = similarity !== undefined;
        const level = isVisual ? similarityLevel(similarity) : null;
        const confirmed = confirmedProductId === result.product_id;
        return <Card key={result.product_id} className={confirmed ? "border-foreground" : undefined}>
          <CardContent className="grid gap-4 p-4 sm:grid-cols-[104px_1fr] xl:grid-cols-[104px_1fr_auto] xl:items-center">
            {result.primary_image_id ? <ProductImage imageId={result.primary_image_id} alt={result.name} className="aspect-square w-26 rounded-md object-cover" /> : <div className="flex aspect-square w-26 items-center justify-center rounded-md bg-muted text-xs text-muted-foreground">No image</div>}
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline">#{index + 1}</Badge>{isVisual && level ? <Badge variant={level === "LOW" ? "outline" : "default"}>{levelLabels[level]}</Badge> : <Badge>Barcode ตรงกัน</Badge>}</div><p className="mt-2 truncate font-mono text-sm">{result.sku}</p><h2 className="truncate font-semibold">{result.name}</h2>{isVisual ? <p className="mt-1 text-sm text-muted-foreground">Similarity {(similarity * 100).toFixed(2)}%</p> : null}</div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1"><Button disabled={busy || Boolean(confirmedProductId)} onClick={() => { void confirm(result.product_id); }}>{confirmed ? <Check /> : <ShieldCheck />}{confirmed ? "ยืนยันแล้ว" : "ยืนยันสินค้านี้"}</Button><Button asChild variant="outline"><Link href={`/products/${result.product_id}`}>ตรวจรายละเอียด</Link></Button></div>
          </CardContent>
        </Card>;
      })}
      {timing ? <p className="text-right text-xs text-muted-foreground">Preprocess {timing.preprocessingMs.toFixed(0)} ms · Model + embedding {timing.modelAndEmbeddingMs.toFixed(0)} ms · Search + log {timing.vectorSearchMs.toFixed(0)} ms · Total {timing.totalMs.toFixed(0)} ms</p> : null}
    </div>
  </div>;
}
