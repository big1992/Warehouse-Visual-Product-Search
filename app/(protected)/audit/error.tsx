"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AuditError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <div className="space-y-4"><div className="flex items-center gap-2 text-destructive"><AlertTriangle /><h1 className="text-xl font-semibold">โหลด Audit trail ไม่สำเร็จ</h1></div><p className="text-sm text-muted-foreground">รายการ audit ไม่ถูกแก้ไข กรุณาตรวจการเชื่อมต่อแล้วลองใหม่</p><Button onClick={reset}>ลองอีกครั้ง</Button></div>;
}
