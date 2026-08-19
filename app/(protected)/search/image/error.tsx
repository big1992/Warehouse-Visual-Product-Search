"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export default function VisualSearchError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <Alert variant="destructive"><AlertTitle>เปิด Visual Search ไม่สำเร็จ</AlertTitle><AlertDescription className="mt-2">ตรวจการเชื่อมต่อฐานข้อมูลและ active model metadata แล้วลองใหม่</AlertDescription><Button className="mt-4" variant="outline" onClick={reset}>ลองใหม่</Button></Alert>;
}
