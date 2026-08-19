import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PickingTaskPanel } from "@/components/picking/picking-task-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getPickingTask } from "@/lib/picking/data";

export default async function PickingTaskPage({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  const view = await getPickingTask(taskId);
  if (!view) notFound();
  return <div className="space-y-6">
    <div><Button asChild variant="ghost" className="mb-3"><Link href="/picking"><ArrowLeft /> กลับคิว</Link></Button><div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{view.task.status}</Badge><span className="font-mono text-sm">{view.order.order_no}</span></div><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Picking task</h1></div>
    <PickingTaskPanel view={view} />
  </div>;
}
