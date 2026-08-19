import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PackingTaskPanel } from "@/components/packing/packing-task-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getPackingTask } from "@/lib/packing/data";

export default async function PackingTaskPage({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = await params;
  const view = await getPackingTask(taskId);
  if (!view) notFound();
  return <div className="space-y-6">
    <div><Button asChild variant="ghost" className="mb-3"><Link href="/packing"><ArrowLeft /> กลับคิว</Link></Button><div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{view.task.status}</Badge><span className="font-mono text-sm">{view.order.order_no}</span></div><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Packing task</h1></div>
    <PackingTaskPanel view={view} />
  </div>;
}
