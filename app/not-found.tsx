import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-4 text-center">
      <div className="space-y-4"><p className="text-6xl font-semibold">404</p><h1 className="text-xl font-medium">ไม่พบหน้าที่ต้องการ</h1><Button asChild><Link href="/dashboard">กลับหน้าภาพรวม</Link></Button></div>
    </main>
  );
}
