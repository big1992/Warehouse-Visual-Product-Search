import { Skeleton } from "@/components/ui/skeleton";
export default function InventoryLoading() { return <div className="space-y-6"><Skeleton className="h-10 w-56" /><Skeleton className="h-10 w-full" /><div className="grid gap-4 sm:grid-cols-3"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div><Skeleton className="h-72" /></div>; }
