"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ProductsError({ reset }: { reset: () => void }) {
  return <div className="flex min-h-72 flex-col items-center justify-center gap-4 text-center"><AlertCircle className="size-10 text-destructive" /><div><h1 className="font-semibold">โหลดข้อมูลสินค้าไม่สำเร็จ</h1><p className="text-sm text-muted-foreground">กรุณาลองใหม่อีกครั้ง</p></div><Button onClick={reset}>ลองใหม่</Button></div>;
}
