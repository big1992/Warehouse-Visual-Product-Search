import Link from "next/link";
import { Boxes, ScanBarcode, LayoutDashboard, LogOut, Menu, PackageSearch, ShieldCheck, Warehouse, ClipboardList, ListChecks, PackageCheck } from "lucide-react";
import { logoutAction } from "@/app/(auth)/login/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { roleLabel } from "@/lib/auth/roles";
import type { Profile } from "@/lib/auth/profile";

function Navigation({ canViewAudit }: { canViewAudit: boolean }) {
  return (
    <nav aria-label="เมนูหลัก" className="space-y-2">
      <Button asChild variant="secondary" className="w-full justify-start">
        <Link href="/dashboard"><LayoutDashboard /> ภาพรวม</Link>
      </Button>
      <Button asChild variant="ghost" className="w-full justify-start">
        <Link href="/products"><PackageSearch /> สินค้า</Link>
      </Button>
      <Button asChild variant="ghost" className="w-full justify-start">
        <Link href="/warehouses"><Warehouse /> คลังและ Location</Link>
      </Button>
      <Button asChild variant="ghost" className="w-full justify-start">
        <Link href="/inventory"><ClipboardList /> สต็อกและ Ledger</Link>
      </Button>
      <Button asChild variant="ghost" className="w-full justify-start">
        <Link href="/search/image"><ScanBarcode /> Camera & Barcode Search</Link>
      </Button>
      <Button asChild variant="ghost" className="w-full justify-start">
        <Link href="/picking"><ListChecks /> Picking</Link>
      </Button>
      <Button asChild variant="ghost" className="w-full justify-start">
        <Link href="/packing"><PackageCheck /> Packing</Link>
      </Button>
      {canViewAudit ? <Button asChild variant="ghost" className="w-full justify-start">
        <Link href="/audit"><ShieldCheck /> Audit trail</Link>
      </Button> : null}
      <div className="rounded-lg border border-dashed p-3 text-sm text-muted-foreground">
        <div className="mb-2 flex items-center gap-2 font-medium text-foreground"><ShieldCheck className="size-4" /> MVP hardening</div>
        Phase 8 พร้อม Production checklist แล้ว
      </div>
    </nav>
  );
}

export function AppShell({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  const displayName = profile.display_name?.trim() || "Warehouse user";
  const canViewAudit = profile.role === "ADMIN" || profile.role === "WAREHOUSE_MANAGER";
  return (
    <div className="min-h-dvh bg-muted/20">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
        <div className="flex h-16 items-center gap-3 px-4 lg:px-6">
          <Sheet>
            <SheetTrigger asChild><Button variant="outline" size="icon" className="lg:hidden" aria-label="เปิดเมนู"><Menu /></Button></SheetTrigger>
            <SheetContent side="left" className="w-72 p-5">
              <SheetHeader className="px-0"><SheetTitle className="flex items-center gap-2"><Boxes /> Warehouse Ops</SheetTitle></SheetHeader>
              <Separator className="my-4" /><Navigation canViewAudit={canViewAudit} />
            </SheetContent>
          </Sheet>
          <Link href="/dashboard" className="flex items-center gap-2 font-semibold"><Boxes className="size-5" /><span className="hidden sm:inline">Warehouse Ops</span></Link>
          <div className="ml-auto flex min-w-0 items-center gap-3">
            <div className="hidden min-w-0 text-right sm:block"><p className="truncate text-sm font-medium">{displayName}</p><Badge variant="outline" className="text-[10px]">{roleLabel(profile.role)}</Badge></div>
            <form action={logoutAction}><Button variant="outline" size="icon" aria-label="ออกจากระบบ"><LogOut /></Button></form>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl lg:grid-cols-[240px_1fr]">
        <aside className="hidden min-h-[calc(100dvh-4rem)] border-r p-4 lg:block"><Navigation canViewAudit={canViewAudit} /></aside>
        <main className="min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
      {!profile.is_active ? <div className="fixed inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-destructive p-3 text-sm text-white"><ShieldCheck className="size-4" /> บัญชีนี้ถูกระงับการใช้งาน</div> : null}
    </div>
  );
}
