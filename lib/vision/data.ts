import { createClient } from "@/lib/supabase/server";
import { requireCompatibleModel } from "@/lib/vision/search";

export async function getActiveEmbeddingModel() {
  const supabase = await createClient();
  const result = await supabase.rpc("get_active_embedding_model");
  if (result.error) throw new Error("โหลด Visual Search model metadata ไม่สำเร็จ");
  return requireCompatibleModel(result.data[0]);
}
