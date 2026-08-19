import { Skeleton } from "@/components/ui/skeleton";

export default function AuditLoading() {
  return <div className="space-y-5"><Skeleton className="h-9 w-52" /><Skeleton className="h-36 w-full" />{Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-32 w-full" />)}</div>;
}
