"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader><AlertTriangle className="size-6 text-destructive" /><CardTitle>เกิดข้อผิดพลาด</CardTitle></CardHeader>
        <CardContent className="space-y-4"><p className="text-sm text-muted-foreground">ไม่สามารถโหลดหน้านี้ได้ กรุณาลองอีกครั้ง</p><Button onClick={reset}>ลองอีกครั้ง</Button></CardContent>
      </Card>
    </main>
  );
}
