"use client";

import { useMemo, useState } from "react";
import { Download, FlaskConical, LoaderCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { benchmarkMetrics, type BenchmarkCaseResult } from "@/lib/vision/benchmark";
import { searchVisualProducts } from "@/lib/vision/browser-search";
import type { ActiveEmbeddingModel } from "@/lib/vision/search";

type ProductOption = { id: string; sku: string; name: string };

export function BenchmarkPanel({ model, products }: { model: ActiveEmbeddingModel; products: ProductOption[] }) {
  const [expectedProductId, setExpectedProductId] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [cases, setCases] = useState<BenchmarkCaseResult[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string>();
  const [current, setCurrent] = useState(0);
  const metrics = useMemo(() => benchmarkMetrics(cases), [cases]);

  async function runBenchmark() {
    if (!expectedProductId || !files.length) return;
    setRunning(true);
    setError(undefined);
    setCases([]);
    const output: BenchmarkCaseResult[] = [];
    try {
      for (const [index, file] of files.entries()) {
        setCurrent(index + 1);
        const search = await searchVisualProducts(file, model);
        output.push({
          fileName: file.name,
          expectedProductId,
          results: search.results,
          totalMs: search.timing.totalMs,
          embeddingMs: search.timing.modelAndEmbeddingMs,
          vectorSearchMs: search.timing.vectorSearchMs,
        });
        setCases([...output]);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "รัน benchmark ไม่สำเร็จ");
    } finally {
      setRunning(false);
    }
  }

  function downloadReport() {
    const report = {
      generatedAt: new Date().toISOString(),
      model,
      metrics,
      cases: cases.map((item) => ({
        fileName: item.fileName,
        expectedProductId: item.expectedProductId,
        resultProductIds: item.results.map((result) => result.product_id),
        similarities: item.results.map((result) => result.similarity),
        totalMs: item.totalMs,
        embeddingMs: item.embeddingMs,
        vectorSearchMs: item.vectorSearchMs,
      })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `visual-search-benchmark-${Date.now()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return <div className="space-y-6">
    <Card><CardHeader><CardTitle className="flex items-center gap-2"><FlaskConical /> Benchmark run</CardTitle></CardHeader><CardContent className="grid gap-5 sm:grid-cols-2">
      <div className="space-y-2"><Label>Expected product</Label><Select value={expectedProductId} onValueChange={setExpectedProductId} disabled={running}><SelectTrigger><SelectValue placeholder="เลือก SKU ที่ถูกต้อง" /></SelectTrigger><SelectContent>{products.map((product) => <SelectItem key={product.id} value={product.id}>{product.sku} — {product.name}</SelectItem>)}</SelectContent></Select></div>
      <div className="space-y-2"><Label htmlFor="benchmark-images">Test images ที่ไม่ใช่ reference</Label><input id="benchmark-images" type="file" accept="image/*" multiple disabled={running} className="block h-10 w-full rounded-md border px-3 py-2 text-sm" onChange={(event) => setFiles([...event.target.files ?? []])} /><p className="text-xs text-muted-foreground">เลือกหลายรูปของ SKU เดียวกันต่อหนึ่งรอบ</p></div>
      <div className="sm:col-span-2"><Button className="w-full sm:w-auto" disabled={!expectedProductId || !files.length || running} onClick={() => { void runBenchmark(); }}>{running ? <LoaderCircle className="animate-spin" /> : <FlaskConical />}{running ? `กำลังทดสอบ ${current}/${files.length}` : `รัน ${files.length} cases`}</Button></div>
      {error ? <Alert variant="destructive" className="sm:col-span-2"><AlertTitle>Benchmark หยุดทำงาน</AlertTitle><AlertDescription>{error}</AlertDescription></Alert> : null}
    </CardContent></Card>

    {cases.length ? <><div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Metric label="Cases" value={String(metrics.total)} />
      <Metric label="Top-1 hit rate" value={`${(metrics.top1 * 100).toFixed(1)}%`} />
      <Metric label="Top-3 hit rate" value={`${(metrics.top3 * 100).toFixed(1)}%`} />
      <Metric label="Top-5 hit rate" value={`${(metrics.top5 * 100).toFixed(1)}%`} />
      <Metric label="Embedding avg" value={`${metrics.averageEmbeddingMs.toFixed(0)} ms`} />
      <Metric label="Search avg" value={`${metrics.averageVectorSearchMs.toFixed(0)} ms`} />
    </div><div className="flex justify-end"><Button variant="outline" onClick={downloadReport}><Download /> ดาวน์โหลด JSON report</Button></div></> : <Alert><AlertTitle>ยังไม่มี benchmark result</AlertTitle><AlertDescription>เริ่มด้วย test image ที่แยกจาก reference image และค่อยสะสมอย่างน้อย 5–10 รูปต่อ SKU รายงานนี้เป็น measurement harness ไม่ใช่การยืนยัน SKU อัตโนมัติ</AlertDescription></Alert>}
  </div>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-semibold">{value}</p></CardContent></Card>;
}
