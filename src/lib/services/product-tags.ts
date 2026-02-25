import { getSupabaseServiceClient } from "@/lib/supabase";

export type ProductTag = {
    id?: string;
    user_id: string;
    name: string;
    sort_order?: number;
    created_at?: string;
};

const table = "product_tags";

/**
 * 获取用户的产品标签列表
 */
export const listProductTags = async (userId: string) => {
    const supabase = getSupabaseServiceClient();
    const { data, error } = await supabase
        .from(table)
        .select("*")
        .eq("user_id", userId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });

    if (error) throw new Error(`获取标签列表失败: ${error.message}`);
    return data as ProductTag[];
};

/**
 * 创建产品标签
 */
export const createProductTag = async (userId: string, name: string) => {
    const supabase = getSupabaseServiceClient();

    // 获取当前最大排序值
    const { data: existing } = await supabase
        .from(table)
        .select("sort_order")
        .eq("user_id", userId)
        .order("sort_order", { ascending: false })
        .limit(1);

    const maxOrder = existing?.[0]?.sort_order || 0;

    const { data, error } = await supabase
        .from(table)
        .insert({
            user_id: userId,
            name: name.trim(),
            sort_order: maxOrder + 1
        })
        .select("*")
        .single();

    if (error) {
        if (error.code === "23505") {
            throw new Error("标签已存在");
        }
        throw new Error(`创建标签失败: ${error.message}`);
    }
    return data as ProductTag;
};

/**
 * 删除产品标签
 */
export const deleteProductTag = async (userId: string, tagId: string) => {
    const supabase = getSupabaseServiceClient();
    const { error } = await supabase
        .from(table)
        .delete()
        .eq("id", tagId)
        .eq("user_id", userId); // 确保只能删除自己的标签

    if (error) throw new Error(`删除标签失败: ${error.message}`);
    return true;
};
