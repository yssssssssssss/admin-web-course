import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { getSessionUser } from '@/lib/server-session';

const supabase = getSupabaseServiceClient();

const stripPromptLabel = (value: unknown) => {
  if (typeof value !== 'string') return value;
  let out = value.trim();
  const labels = ['上装', '外套', '内搭', '下装', '鞋子', '鞋', '配饰', '饰品', '场景'];
  for (const label of labels) {
    const variants = [`${label}：`, `${label}:`, `${label} :`, `${label} ：`];
    for (const v of variants) {
      if (out.startsWith(v)) {
        out = out.slice(v.length).trim();
        break;
      }
    }
  }
  return out;
};

// 定义场景分类数据类型
interface FeedsCategory {
  id: string;
  feed_name: string;
  sort_number: number;
  scene_status: boolean;
}

// 处理获取场景分类请求
async function GET_CATEGORIES(): Promise<NextResponse> {
  try {
    const { data, error } = await supabase
      .from('feeds_category')
      .select('*')
      .order('sort_number', { ascending: true });

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// 处理创建场景分类请求
async function POST_CATEGORIES(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { feed_name } = await request.json();

    if (!feed_name) {
      return NextResponse.json({ error: '场景分类名称不能为空' }, { status: 400 });
    }

    // 获取当前最大排序号
    const { data: maxSortData } = await supabase
      .from('feeds_category')
      .select('sort_number')
      .order('sort_number', { ascending: false })
      .limit(1);

    const newSortNumber = maxSortData && maxSortData.length > 0 ? (maxSortData[0].sort_number || 0) + 1 : 1;

    const { data, error } = await supabase
      .from('feeds_category')
      .insert([
        { 
          feed_name, 
          sort_number: newSortNumber, 
          scene_status: true 
        }
      ])
      .select('*')
      .single();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// 处理更新场景分类请求
async function PATCH_CATEGORIES(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { id, feed_name, scene_status } = await request.json();

    if (!id) {
      return NextResponse.json({ error: '分类ID不能为空' }, { status: 400 });
    }

    const updates: Partial<FeedsCategory> = {};
    if (feed_name !== undefined) updates.feed_name = feed_name;
    if (scene_status !== undefined) updates.scene_status = scene_status;

    const { data, error } = await supabase
      .from('feeds_category')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// 处理删除场景分类请求
async function DELETE_CATEGORIES(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '分类ID不能为空' }, { status: 400 });
    }

    // 检查是否有关联的feed
    const { data: feedsData } = await supabase
      .from('feeds')
      .select('id')
      .eq('category_id', id);

    if (feedsData && feedsData.length > 0) {
      return NextResponse.json({ error: '该场景分类下存在关联的feed，无法删除' }, { status: 400 });
    }

    const { error } = await supabase
      .from('feeds_category')
      .delete()
      .eq('id', id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}



// 检测并修复指定分类的sort_number重复值
async function fixDuplicateSortNumbers(categoryId?: string): Promise<void> {
  // 构建查询，获取需要修复的feed
  let query = supabase
    .from('feeds')
    .select('id, category_id, sort_number')
    .order('category_id', { ascending: true })
    .order('sort_number', { ascending: true })
    .order('id', { ascending: true });

  // 按分类过滤
  if (categoryId) {
    query = query.eq('category_id', categoryId);
  }

  const { data: feeds, error: fetchError } = await query;
  if (fetchError) throw fetchError;

  if (!feeds || feeds.length === 0) {
    return; // 没有数据需要修复
  }

  // 按分类分组
  const feedsByCategory: Record<string, typeof feeds> = {};
  feeds.forEach(feed => {
    if (!feedsByCategory[feed.category_id]) {
      feedsByCategory[feed.category_id] = [];
    }
    feedsByCategory[feed.category_id].push(feed);
  });

  // 修复每个分类的重复值
  for (const catId in feedsByCategory) {
    const categoryFeeds = feedsByCategory[catId];
    let currentSortNumber = 1;
    const updates: Array<{ id: string; sort_number: number }> = [];

    // 遍历feed，为每个feed分配唯一的sort_number
    for (const feed of categoryFeeds) {
      if (feed.sort_number !== currentSortNumber) {
        updates.push({
          id: feed.id,
          sort_number: currentSortNumber
        });
      }
      currentSortNumber++;
    }

    // 如果有需要更新的feed，批量更新
    if (updates.length > 0) {
      const { error: updateError } = await supabase
        .from('feeds')
        .upsert(updates, {
          onConflict: 'id',
          ignoreDuplicates: false
        });
      if (updateError) throw updateError;
    }
  }
}

// 处理获取feed列表请求
async function GET_FEEDS(request: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = (page - 1) * limit;
    const categoryId = searchParams.get('categoryId');
    const fixDuplicates = searchParams.get('fixDuplicates') === 'true';

    // 如果需要修复重复值，先执行修复
    if (fixDuplicates) {
      const session = await getSessionUser();
      if (!session) {
        return NextResponse.json({ error: '未登录' }, { status: 401 });
      }
      await fixDuplicateSortNumbers(categoryId || undefined);
    }

    // 构建查询
    let query = supabase
      .from('feeds')
      .select('*, feeds_category(feed_name)')
      .order('sort_number', { ascending: true })
      .order('id', { ascending: true });

    // 按分类过滤
    if (categoryId) {
      query = query.eq('category_id', categoryId);
    }

    // 获取总数（使用单独的count查询）
    const countQuery = supabase
      .from('feeds')
      .select('*', { count: 'exact', head: true });
    if (categoryId) {
      countQuery.eq('category_id', categoryId);
    }
    const { count: totalCount } = await countQuery;

    // 获取分页数据
    const { data, error } = await query
      .range(offset, offset + limit - 1);

    if (error) throw error;

    return NextResponse.json({ 
      data, 
      pagination: { 
        page, 
        limit, 
        total: totalCount || 0,
        totalPages: Math.ceil((totalCount || 0) / limit)
      } 
    });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// 处理创建feed请求
async function POST_FEEDS(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const feedData = await request.json();

    if (!feedData.category_id) {
      return NextResponse.json({ error: '场景分类ID不能为空' }, { status: 400 });
    }

    let newSortNumber: number;
    
    // 如果前端提供了sort_number，直接使用
    if (feedData.sort_number !== undefined && feedData.sort_number !== null) {
      newSortNumber = feedData.sort_number;
    } else {
      // 否则获取当前分类下的最大排序号，生成新的排序号
      const { data: maxSortData } = await supabase
        .from('feeds')
        .select('sort_number')
        .eq('category_id', feedData.category_id)
        .order('sort_number', { ascending: false })
        .limit(1);

      newSortNumber = maxSortData && maxSortData.length > 0 ? (maxSortData[0].sort_number || 0) + 1 : 1;
    }

    // 使用事务确保数据一致性
    const { data, error } = await supabase
      .from('feeds')
      .insert([
        { 
          ...feedData, 
          sort_number: newSortNumber, 
          status: feedData.status ?? true 
        }
      ])
      .select('*, feeds_category(feed_name)')
      .single();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// 处理更新feed请求
async function PATCH_FEEDS(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const payload = await request.json();

    // 批量更新（用于拖拽排序）
    if (Array.isArray(payload?.updates)) {
      const updates: Array<{ id: string; sort_number: number }> = payload.updates
        .filter((item: any) => item && typeof item.id === 'string' && item.id.trim().length > 0)
        .map((item: any) => {
          const n = Number(item.sort_number);
          return { id: item.id, sort_number: n };
        });

      if (updates.length === 0) {
        return NextResponse.json({ error: '更新列表不能为空' }, { status: 400 });
      }

      for (const item of updates) {
        if (!Number.isInteger(item.sort_number) || item.sort_number <= 0) {
          return NextResponse.json({ error: 'sort_number必须为正整数' }, { status: 400 });
        }
      }

      // 先找出涉及到的分类（用于后续归一化修复重复/缺失 sort_number）
      const ids = updates.map((u) => u.id);
      const { data: idRows, error: idFetchError } = await supabase
        .from('feeds')
        .select('id, category_id')
        .in('id', ids);
      if (idFetchError) throw idFetchError;

      const categoryIds = Array.from(
        new Set((idRows || []).map((r: any) => r?.category_id).filter((v: any) => typeof v === 'string' && v.length > 0))
      );

      // 顺序执行更新，避免并发写入加剧不一致；更新后对涉及分类进行一次归一化
      const failures: string[] = [];
      for (const item of updates) {
        const { error, data } = await supabase
          .from('feeds')
          .update({ sort_number: item.sort_number })
          .eq('id', item.id)
          .select('id')
          .single();
        if (error) {
          failures.push(error.message);
          continue;
        }
        if (!data?.id) {
          failures.push('更新失败：未找到记录');
        }
      }

      for (const categoryId of categoryIds) {
        await fixDuplicateSortNumbers(categoryId);
      }

      if (failures.length > 0) {
        return NextResponse.json({ error: failures[0] }, { status: 500 });
      }

      return NextResponse.json({
        success: true,
        updated: updates.length
      });
    }

    const { id, ...updateData } = payload;

    if (!id) {
      return NextResponse.json({ error: 'Feed ID不能为空' }, { status: 400 });
    }

    // 白名单字段，避免前端透传更新任意列
    const allowedKeys = new Set([
      'img_url',
      'feed_title',
      'feed_itme',
      'category_id',
      'character_style',
      'status',
      'sort_number',
      'img_source',
      'prompt_top',
      'prompt_top1',
      'prompt_top2',
      'prompt_bottom',
      'prompt_shoes',
      'prompt_accessories',
      'prompt_scene',
      'style_summary',
      'suitable_scenes',
      'suitable_seasons',
      'ai_analyzed_at',
      'ai_provider',
      'ai_model',
      'ai_prompt_version',
    ]);

    const safeUpdateData: Record<string, unknown> = {};
    Object.keys(updateData || {}).forEach((key) => {
      if (!allowedKeys.has(key)) return;
      if (key.startsWith('prompt_')) {
        safeUpdateData[key] = stripPromptLabel(updateData[key]);
        return;
      }
      safeUpdateData[key] = updateData[key];
    });

    if (Object.keys(safeUpdateData).length === 0) {
      return NextResponse.json({ error: '无可更新字段' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('feeds')
      .update(safeUpdateData)
      .eq('id', id)
      .select('*, feeds_category(feed_name)')
      .single();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// 处理删除feed请求
async function DELETE_FEEDS(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Feed ID不能为空' }, { status: 400 });
    }

    const { error } = await supabase
      .from('feeds')
      .delete()
      .eq('id', id);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}



// 处理feed状态切换请求
async function TOGGLE_FEED_STATUS(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Feed ID不能为空' }, { status: 400 });
    }

    // 获取当前状态
    const { data: currentFeed } = await supabase
      .from('feeds')
      .select('status')
      .eq('id', id)
      .single();

    if (!currentFeed) {
      return NextResponse.json({ error: 'Feed不存在' }, { status: 404 });
    }

    // 切换状态
    const newStatus = !currentFeed.status;

    const { data, error } = await supabase
      .from('feeds')
      .update({ status: newStatus })
      .eq('id', id)
      .select('*, feeds_category(feed_name)')
      .single();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// 处理分类状态切换请求
async function TOGGLE_CATEGORY_STATUS(request: NextRequest): Promise<NextResponse> {
  try {
    const session = await getSessionUser();
    if (!session) {
      return NextResponse.json({ error: '未登录' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: '分类ID不能为空' }, { status: 400 });
    }

    // 获取当前状态
    const { data: currentCategory } = await supabase
      .from('feeds_category')
      .select('scene_status')
      .eq('id', id)
      .single();

    if (!currentCategory) {
      return NextResponse.json({ error: '分类不存在' }, { status: 404 });
    }

    // 切换状态
    const newStatus = !currentCategory.scene_status;

    const { data, error } = await supabase
      .from('feeds_category')
      .update({ scene_status: newStatus })
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;

    return NextResponse.json({ data });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

// 主API处理函数
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const isCategory = searchParams.get('category') === 'true';
  const isToggleStatus = searchParams.get('toggleStatus') === 'true';

  if (isToggleStatus) {
    if (isCategory) {
      return TOGGLE_CATEGORY_STATUS(request);
    }
    return TOGGLE_FEED_STATUS(request);
  }

  if (isCategory) {
    return GET_CATEGORIES();
  }

  return GET_FEEDS(request);
}

export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const isCategory = searchParams.get('category') === 'true';

  if (isCategory) {
    return POST_CATEGORIES(request);
  }

  return POST_FEEDS(request);
}

export async function PATCH(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const isCategory = searchParams.get('category') === 'true';

  if (isCategory) {
    return PATCH_CATEGORIES(request);
  }

  return PATCH_FEEDS(request);
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const isCategory = searchParams.get('category') === 'true';

  if (isCategory) {
    return DELETE_CATEGORIES(request);
  }

  return DELETE_FEEDS(request);
}
