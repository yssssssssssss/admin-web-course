import { getSupabaseServiceClient } from "@/lib/supabase";

const tableName = "spaces";
const NAME_MAX_LENGTH = 50;

type SpaceRow = {
  id: string;
  owner_id: string;
  name: string | null;
};

export const getShareName = async (userId: string): Promise<string> => {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from(tableName)
    .select("id, owner_id, name")
    .eq("owner_id", userId)
    .limit(1)
    .maybeSingle<SpaceRow>();

  if (error) {
    throw new Error(`读取分享设置失败: ${error.message}`);
  }

  return data?.name ?? "";
};

export const saveShareName = async (userId: string, rawName: string): Promise<string> => {
  const supabase = getSupabaseServiceClient();
  const name = rawName.slice(0, NAME_MAX_LENGTH);

  const { data: existing, error: queryError } = await supabase
    .from(tableName)
    .select("id, owner_id, name")
    .eq("owner_id", userId)
    .limit(1)
    .maybeSingle<SpaceRow>();

  if (queryError) {
    throw new Error(`查询空间失败: ${queryError.message}`);
  }

  if (!existing?.id) {
    const { data: created, error: createError } = await supabase
      .from(tableName)
      .insert({ owner_id: userId, name })
      .select("id, owner_id, name")
      .maybeSingle<SpaceRow>();

    if (createError) {
      throw new Error(`创建空间失败: ${createError.message}`);
    }

    return created?.name ?? name;
  }

  const { data: updated, error: updateError } = await supabase
    .from(tableName)
    .update({ name })
    .eq("id", existing.id)
    .select("id, owner_id, name")
    .maybeSingle<SpaceRow>();

  if (updateError) {
    throw new Error(`保存分享设置失败: ${updateError.message}`);
  }

  return updated?.name ?? name;
};

export { NAME_MAX_LENGTH };
