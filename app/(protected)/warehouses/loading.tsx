import { Skeleton } from "@/components/ui/skeleton";
export default function WarehousesLoading() { return <div className="space-y-6"><Skeleton className="h-10 w-64" /><div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div></div>; }
