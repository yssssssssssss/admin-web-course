import { getSupabaseServiceClient } from "@/lib/supabase";

export type CaseRecord = {
  id?: string;
  title: string;
  content: string;
  images: string[];
  tags: string[];
  related_products: string[];
  user_id?: string;
  user_name?: string;
  user_avatar?: string;
  status: "draft" | "published" | "rejected";
  rejection_reason?: string | null;
  is_pinned?: boolean;
  pinned_at?: string | null;
  created_at?: string;
  updated_at?: string;
};

const table = "cases";

/**
 * 获取用户的案例列表（按用户隔离）
 */
export const listCases = async (userId: string) => {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from(table)
    .select("*")
    .eq("user_id", userId)  // 按用户过滤
    .order("created_at", { ascending: false });
  if (error) throw new Error(`获取案例列表失败: ${error.message}`);

  // 自定义排序：待审核 → 置顶 → 发布时间
  const cases = data as CaseRecord[];
  return cases.sort((a, b) => {
    // 1. 待审核案例优先
    if (a.status === 'draft' && b.status !== 'draft') return -1;
    if (a.status !== 'draft' && b.status === 'draft') return 1;

    // 2. 置顶案例其次
    if (a.is_pinned && !b.is_pinned) return -1;
    if (!a.is_pinned && b.is_pinned) return 1;

    // 3. 按时间排序
    const aTime = a.pinned_at || a.created_at || '';
    const bTime = b.pinned_at || b.created_at || '';
    return bTime.localeCompare(aTime);
  });
};

/**
 * 获取案例详情（验证归属权）
 */
export const getCaseById = async (id: string, userId?: string) => {
  const supabase = getSupabaseServiceClient();
  const query = supabase.from(table).select("*").eq("id", id);

  // 如果提供了 userId，验证归属权
  if (userId) {
    query.eq("user_id", userId);
  }

  const { data, error } = await query.single();
  if (error) throw new Error(`获取案例详情失败: ${error.message}`);
  return data as CaseRecord;
};

/**
 * 创建案例（绑定用户）
 */
export const createCase = async (userId: string, payload: Omit<CaseRecord, 'user_id'>) => {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from(table)
    .insert({ ...payload, user_id: userId })
    .select("*")
    .single();
  if (error) throw new Error(`创建案例失败: ${error.message}`);
  return data as CaseRecord;
};

/**
 * 更新案例（验证归属权）
 */
export const updateCase = async (id: string, userId: string, payload: Partial<CaseRecord>) => {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from(table)
    .update(payload)
    .eq("id", id)
    .eq("user_id", userId)  // 只能更新自己的案例
    .select("*")
    .single();
  if (error) throw new Error(`更新案例失败: ${error.message}`);
  return data as CaseRecord;
};

/**
 * 驳回案例
 */
export const rejectCase = async (id: string, userId: string, reason: string) => {
  return updateCase(id, userId, { status: "rejected", rejection_reason: reason });
};

/**
 * 删除案例（验证归属权）
 */
export const deleteCase = async (id: string, userId: string) => {
  const supabase = getSupabaseServiceClient();
  const { error, count } = await supabase
    .from(table)
    .delete()
    .eq("id", id)
    .eq("user_id", userId);  // 只能删除自己的案例
  if (error) throw new Error(`删除案例失败: ${error.message}`);
  if (count === 0) throw new Error("案例不存在或无权限删除");
  return true;
};

/**
 * 置顶案例（验证归属权）
 */
export const pinCase = async (id: string, userId: string) => {
  return updateCase(id, userId, { is_pinned: true, pinned_at: new Date().toISOString() });
};

/**
 * 取消置顶（验证归属权）
 */
export const unpinCase = async (id: string, userId: string) => {
  return updateCase(id, userId, { is_pinned: false, pinned_at: null });
};