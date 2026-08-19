import { Skeleton } from "@/components/ui/skeleton";

export default function PackingLoading() {
  return <div className="space-y-5"><Skeleton className="h-8 w-52" /><Skeleton className="h-28 w-full" /><Skeleton className="h-44 w-full" /></div>;
}
