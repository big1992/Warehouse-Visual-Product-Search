"use client";

import { useState } from "react";
import { BrainCircuit, CheckCircle2, LoaderCircle } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { indexProductImage } from "@/lib/vision/browser-search";
import type { ActiveEmbeddingModel } from "@/lib/vision/search";

export function ImageIndexButton({ productId, imageId, model }: { productId: string; imageId: string; model: ActiveEmbeddingModel }) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [message, setMessage] = useState<string>();
  const [progress, setProgress] = useState<number>();

  async function indexImage() {
    setStatus("loading");
    setMessage(undefined);
    try {
      await indexProductImage(productId, imageId, model, (event) => {
        if (event.progress !== undefined) setProgress(Math.round(event.progress));
      });
      setStatus("done");
      setMessage("สร้างและบันทึก embedding แล้ว");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "สร้าง embedding ไม่สำเร็จ");
    }
  }

  return <div className="space-y-2">
    <Button type="button" variant="outline" className="w-full" disabled={status === "loading"} onClick={() => { void indexImage(); }}>
      {status === "loading" ? <LoaderCircle className="animate-spin" /> : status === "done" ? <CheckCircle2 /> : <BrainCircuit />}
      {status === "loading" ? `กำลังโหลดโมเดล${progress === undefined ? "" : ` ${progress}%`}` : status === "done" ? "อัปเดต embedding อีกครั้ง" : "สร้าง Visual embedding"}
    </Button>
    {message ? <Alert variant={status === "error" ? "destructive" : "default"}><AlertDescription>{message}</AlertDescription></Alert> : null}
  </div>;
}
