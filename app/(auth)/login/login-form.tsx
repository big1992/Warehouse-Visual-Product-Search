"use client";

import { useActionState } from "react";
import { AlertCircle, LoaderCircle, LogIn } from "lucide-react";
import { loginAction, type LoginState } from "@/app/(auth)/login/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: LoginState = {};

export function LoginForm({ nextPath }: { nextPath?: string }) {
  const [state, action, pending] = useActionState(loginAction, initialState);
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={nextPath ?? ""} />
      {state.error ? (
        <Alert variant="destructive">
          <AlertCircle /><AlertTitle>เข้าสู่ระบบไม่สำเร็จ</AlertTitle><AlertDescription>{state.error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="email">อีเมล</Label>
        <Input id="email" name="email" type="email" autoComplete="email" placeholder="name@company.com" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">รหัสผ่าน</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" minLength={8} required />
      </div>
      <Button type="submit" className="h-12 w-full" disabled={pending}>
        {pending ? <LoaderCircle className="animate-spin" /> : <LogIn />}
        {pending ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
      </Button>
    </form>
  );
}
