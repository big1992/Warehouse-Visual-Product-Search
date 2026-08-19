import { ShieldX } from "lucide-react";
import { logoutAction } from "@/app/(auth)/login/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AccessDeniedPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <ShieldX className="size-7 text-destructive" />
          <CardTitle>ไม่สามารถเข้าใช้งานได้</CardTitle>
          <CardDescription>
            บัญชีนี้ไม่มีสิทธิ์เข้าถึงหน้านี้ หรือไม่มี profile ที่ใช้งานได้ กรุณาติดต่อผู้ดูแลระบบเพื่อตรวจสอบบัญชีและบทบาท
          </CardDescription>
        </CardHeader>
        <CardContent><form action={logoutAction}><Button type="submit" variant="outline" className="w-full">ออกจากระบบ</Button></form></CardContent>
      </Card>
    </main>
  );
}
