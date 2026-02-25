import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';

const supabase = getSupabaseServiceClient();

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
      await fixDuplicateSortNumbers(categoryId || undefined);
    }

    // 构建查询
    let query = supabase
      .from('feeds')
      .select('*, feeds_category(feed_name)')
      .order('sort_number', { ascending: true });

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
    const { id, ...updateData } = await request.json();

    if (!id) {
      return NextResponse.json({ error: 'Feed ID不能为空' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('feeds')
      .update(updateData)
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
