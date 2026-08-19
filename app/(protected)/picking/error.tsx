"use client";

import { Button } from "@/components/ui/button";

export default function PickingError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="rounded-lg border p-6 text-center"><h1 className="text-xl font-semibold">โหลด Picking ไม่สำเร็จ</h1><p className="mt-2 text-sm text-muted-foreground">กรุณาตรวจการเชื่อมต่อ Supabase แล้วลองอีกครั้ง</p><Button className="mt-4" onClick={reset}>ลองใหม่</Button></div>;
}
