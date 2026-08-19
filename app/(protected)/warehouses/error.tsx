"use client";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
export default function WarehousesError({ reset }: { reset: () => void }) { return <div className="flex min-h-72 flex-col items-center justify-center gap-3 text-center"><AlertCircle className="size-10 text-destructive" /><p className="font-medium">โหลดข้อมูลคลังไม่สำเร็จ</p><Button onClick={reset}>ลองใหม่</Button></div>; }
