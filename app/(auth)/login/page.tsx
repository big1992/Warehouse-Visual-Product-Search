import { Boxes, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/app/(auth)/login/login-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { safeRedirectPath } from "@/lib/auth/redirect";

type LoginPageProps = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { next } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><Boxes className="size-6" /></div>
          <div><p className="font-semibold">Warehouse Ops</p><p className="text-sm text-muted-foreground">Visual Product Search</p></div>
        </div>
        <Card>
          <CardHeader><CardTitle className="text-2xl">ยินดีต้อนรับกลับ</CardTitle><CardDescription>เข้าสู่ระบบด้วยบัญชีพนักงานของคุณ</CardDescription></CardHeader>
          <CardContent><LoginForm nextPath={safeRedirectPath(next)} /></CardContent>
        </Card>
        <p className="flex items-center justify-center gap-2 text-center text-xs text-muted-foreground">
          <ShieldCheck className="size-4" /> สิทธิ์การใช้งานถูกควบคุมตามบทบาทและ RLS
        </p>
      </div>
    </main>
  );
}
