import { Trash2 } from "lucide-react";
import { removeProductImageAction } from "@/app/(protected)/products/actions";
import { Button } from "@/components/ui/button";

export function RemoveImageButton({ productId, imageId }: { productId: string; imageId: string }) {
  const action = removeProductImageAction.bind(null, productId, imageId);
  return <form action={action}><Button type="submit" size="sm" variant="destructive"><Trash2 /> ลบรูป</Button></form>;
}
