import { Skeleton } from "@/components/ui/skeleton";

export default function ProductsLoading() {
  return <div className="space-y-6"><Skeleton className="h-10 w-56" /><Skeleton className="h-10 w-full" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="h-32 rounded-xl" />)}</div></div>;
}
