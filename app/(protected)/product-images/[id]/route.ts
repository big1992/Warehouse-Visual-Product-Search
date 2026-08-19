import { createClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return new Response(null, { status: 401 });
  const imageResult = await supabase.from("product_images").select("storage_path").eq("id", id).maybeSingle();
  if (!imageResult.data) return new Response(null, { status: 404 });
  const downloadResult = await supabase.storage.from("product-images").download(imageResult.data.storage_path);
  if (downloadResult.error) return new Response(null, { status: 404 });
  return new Response(downloadResult.data, {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600" },
  });
}
