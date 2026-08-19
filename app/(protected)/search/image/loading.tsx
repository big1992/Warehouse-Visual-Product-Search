import { Skeleton } from "@/components/ui/skeleton";

export default function VisualSearchLoading() {
  return <div className="space-y-6"><Skeleton className="h-20 w-full" /><div className="grid gap-6 lg:grid-cols-[380px_1fr]"><Skeleton className="h-96" /><Skeleton className="h-72" /></div></div>;
}
