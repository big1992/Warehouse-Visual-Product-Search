import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { VisualSearchPanel } from "@/components/visual-search/visual-search-panel";
import { Button } from "@/components/ui/button";
import { getActiveEmbeddingModel } from "@/lib/vision/data";

export default async function VisualSearchPage() {
  const model = await getActiveEmbeddingModel();
  return <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-sm font-medium text-primary">Phase 5 · Camera & Barcode Search</p><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">ค้นหาสินค้าในคลัง</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">สแกน Barcode ก่อน หากอ่านไม่ได้หรือไม่พบจึงค้นหา Top 5 จากภาพ และต้องยืนยันสินค้าด้วยตนเองเสมอ</p></div><Button asChild variant="outline"><Link href="/search/image/benchmark"><FlaskConical /> Benchmark</Link></Button></div>
    <VisualSearchPanel model={model} />
  </div>;
}
