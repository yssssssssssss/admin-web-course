import { getSupabaseServiceClient } from "@/lib/supabase";

export type Activity = {
  id?: string;
  cover_url?: string;
  title: string;
  start_at?: string | null;
  end_at?: string | null;
  location?: string | null;
  jump_url?: string | null;
  status?: "draft" | "published";
  sort_number?: number | null;
  user_id?: string;
  created_at?: string;
  updated_at?: string;
};

const table = "activities";

export const listActivities = async (userId: string): Promise<Activity[]> => {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from(table)
    .select("*")
    .eq("user_id", userId) // 添加user_id过滤，只返回当前用户的活动
    .order("sort_number", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`获取活动列表失败: ${error.message}`);
  }

  return data as Activity[];
};

export const createActivity = async (payload: Activity) => {
  // 参数验证
  if (!payload || typeof payload !== "object") {
    throw new Error("创建活动失败: 无效的活动数据");
  }
  
  if (!payload.title || typeof payload.title !== "string" || payload.title.trim() === "") {
    throw new Error("创建活动失败: 活动标题不能为空");
  }
  
  if (!payload.user_id || typeof payload.user_id !== "string") {
    throw new Error("创建活动失败: 用户ID不能为空");
  }
  
  // 记录创建前的日志
  console.log(`[COMMUNITY SERVICE] Creating activity for user ${payload.user_id}, title: ${payload.title}`);
  
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase.from(table).insert(payload).select("*").single();
  
  if (error) {
    console.error(`[COMMUNITY SERVICE] Create activity error:`, error);
    throw new Error(`创建活动失败: ${error.message} - 错误码: ${error.code}`);
  }
  
  // 记录创建成功的日志
  console.log(`[COMMUNITY SERVICE] Created activity successfully: ${data.id}`);
  
  return data as Activity;
};

export const updateActivity = async (userId: string, id: string, payload: Partial<Activity>) => {
  // 参数验证
  if (!id || typeof id !== "string") {
    throw new Error("更新活动失败: 活动ID不能为空");
  }
  
  if (!payload || typeof payload !== "object") {
    throw new Error("更新活动失败: 无效的活动数据");
  }
  
  // 如果更新标题，验证标题有效性
  if (payload.title !== undefined && (typeof payload.title !== "string" || payload.title.trim() === "")) {
    throw new Error("更新活动失败: 活动标题不能为空");
  }
  
  // 记录更新前的日志
  console.log(`[COMMUNITY SERVICE] Updating activity ${id} with data:`, JSON.stringify(payload, null, 2));
  
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase.from(table).update(payload).eq("id", id).eq("user_id", userId).select("*").single();
  
  if (error) {
    console.error(`[COMMUNITY SERVICE] Update activity error:`, error);
    throw new Error(`更新活动失败: ${error.message} - 错误码: ${error.code}`);
  }
  
  // 记录更新成功的日志
  console.log(`[COMMUNITY SERVICE] Updated activity successfully: ${id}`);
  
  return data as Activity;
};

export const deleteActivity = async (id: string) => {
  const supabase = getSupabaseServiceClient();
  
  try {
    // 1. 先删除关联的活动详情数据
    console.log(`开始删除活动详情，活动ID: ${id}`);
    const deleteCommunityResult = await supabase.from('community').delete().eq('activite_id', id);
    if (deleteCommunityResult.error) {
      throw new Error(`删除活动详情失败: ${deleteCommunityResult.error.message}`);
    }
    console.log(`活动详情删除成功，影响行数: ${deleteCommunityResult.count || 0}`);
    
    // 2. 再删除活动本身
    console.log(`开始删除活动，活动ID: ${id}`);
    const deleteActivityResult = await supabase.from('activities').delete().eq('id', id);
    if (deleteActivityResult.error) {
      throw new Error(`删除活动失败: ${deleteActivityResult.error.message}`);
    }
    console.log(`活动删除成功，影响行数: ${deleteActivityResult.count || 0}`);
    
    return true;
  } catch (error) {
    console.error(`删除活动失败: ${error instanceof Error ? error.message : '未知错误'}`);
    throw error;
  }
};

export async function updateActivitySortOrder(
  userId: string, ids: string[], expected: Record<string, unknown>,
) {
  const { data, error } = await getSupabaseServiceClient().rpc('save_activity_order', {
    p_actor: userId, p_ids: ids, p_expected: expected,
  });
  if (error?.code === 'P0409') return { conflict: true } as const;
  if (error || typeof data !== 'number') throw new Error('保存活动顺序失败');
  return { conflict: false, changed: data } as const;
}
