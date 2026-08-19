import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BenchmarkPanel } from "@/components/visual-search/benchmark-panel";
import { Button } from "@/components/ui/button";
import { listActiveProductOptions } from "@/lib/products/data";
import { getActiveEmbeddingModel } from "@/lib/vision/data";

export default async function VisualSearchBenchmarkPage() {
  const [model, products] = await Promise.all([getActiveEmbeddingModel(), listActiveProductOptions()]);
  return <div className="space-y-6"><div><Button asChild variant="ghost" className="mb-3"><Link href="/search/image"><ArrowLeft /> กลับ Visual Search</Link></Button><p className="text-sm font-medium text-primary">Phase 4 benchmark harness</p><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Visual Search Benchmark</h1><p className="mt-2 max-w-3xl text-sm text-muted-foreground">วัด Top-k hit rate และ latency ด้วย test images ที่ไม่ซ้ำกับ reference images แล้วดาวน์โหลดรายงาน JSON เพื่อเปรียบเทียบรอบถัดไป</p></div><BenchmarkPanel model={model} products={products} /></div>;
}
