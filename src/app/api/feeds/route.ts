import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { isUuid } from '@/lib/course-access';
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



async function feedView(request: NextRequest, view: string, params: URLSearchParams) {
  if (!await getSessionUser()) return NextResponse.json({ error: '未登录' }, { status: 401 });
  const category = params.get('categoryId');
  const offset = Number(params.get('offset') || 0);
  if ((view !== 'summary' && !isUuid(category)) || !Number.isInteger(offset) || offset < 0 || offset > 2147483617) {
    return NextResponse.json({ error: '分类或位置无效' }, { status: 400 });
  }
  const headers = { 'Cache-Control': 'private, no-store' };
  if (view === 'detail') {
    const id = params.get('id');
    if (!isUuid(id)) return NextResponse.json({ error: '图片编号无效' }, { status: 400 });
    const { data, error } = await supabase.from('feeds').select('*').eq('category_id',category)
      .eq('id',id).abortSignal(request.signal).maybeSingle();
    if (error) return NextResponse.json({ error: '图片详情加载失败' }, { status: 500 });
    if (!data) return NextResponse.json({ error: '图片已移动或已删除' }, { status: 404 });
    return NextResponse.json({ data }, { headers });
  }
  if (!['summary','manual','recent','targets'].includes(view)) {
    return NextResponse.json({ error: '未知视图' }, { status: 400 });
  }
  const { data, error } = await supabase.rpc('read_feed_page', {
    p_view: view, p_category: view === 'summary' ? null : category,
    p_offset: offset, p_version: params.get('version'),
  }).abortSignal(request.signal);
  if (error?.code === 'P0409') return NextResponse.json({ error: '分类已更新，请重新加载' }, { status: 409 });
  if (error?.code === 'P0404') return NextResponse.json({ error: '分类不存在' }, { status: 404 });
  if (error) return NextResponse.json({ error: '加载分类失败' }, { status: 500 });
  return NextResponse.json(data, { headers });
}

async function appendFeed(category: unknown, feedId: unknown, image: unknown) {
  if (!isUuid(category) || (feedId === null ? typeof image !== 'string' || !image : !isUuid(feedId))) {
    return NextResponse.json({ error: '图片或分类无效' }, { status: 400 });
  }
  const { data, error } = await supabase.rpc('append_feed', {
    p_category: category, p_feed_id: feedId, p_img_url: image,
  });
  if (error) return NextResponse.json({ error: '无法添加到该分类' }, { status: error.code === 'P0409' ? 409 : 500 });
  return NextResponse.json({ data });
}

// 处理获取feed列表请求
async function GET_FEEDS(request: NextRequest): Promise<NextResponse> {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);
    const offset = (page - 1) * limit;
    const categoryId = searchParams.get('categoryId');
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
    if (feedData.action === 'append') return appendFeed(feedData.category_id, null, feedData.img_url);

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
    if (payload?.action === 'transfer') return appendFeed(payload.category_id, payload.id, null);

    if (payload?.updates !== undefined || payload?.action === 'move' || payload?.action === 'repair') {
      const { categoryId, action, version, updates } = payload;
      const move = action === 'move';
      const repair = action === 'repair';
      if (((move || repair || categoryId != null) && !isUuid(categoryId)) ||
          (move && (!isUuid(payload.id) || !isUuid(payload.targetId) || payload.id === payload.targetId ||
            typeof payload.after !== 'boolean' || typeof version !== 'string' || !/^[a-f0-9]{32}$/.test(version))) ||
          (updates !== undefined && (move || repair || !Array.isArray(updates) || !updates.length ||
            updates.length > 32767 || updates.some(item => !isUuid(item?.id) ||
              !Number.isInteger(item.sort_number) || item.sort_number < 1 || item.sort_number > 32767)))) {
        return NextResponse.json({ error: '排序参数无效' }, { status: 400 });
      }
      const { data, error } = await supabase.rpc('save_feed_order', {
        p_actor: session.userId, p_category: categoryId ?? null,
        p_move: move ? payload.id : null, p_target: move ? payload.targetId : null,
        p_after: move ? payload.after : null, p_expected: version ?? null,
        p_updates: updates ?? null, p_repair: repair,
      });
      if (error?.code === 'P0409') return NextResponse.json({ error: '分类内容已变化，请刷新后重试' }, { status: 409 });
      if (error?.code?.startsWith('22')) return NextResponse.json({ error: '请检查分类和排序序号' }, { status: 400 });
      if (error) return NextResponse.json({ error: '保存排序失败' }, { status: 500 });
      return NextResponse.json(data);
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



export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const isCategory = searchParams.get('category') === 'true';
  if (searchParams.get('toggleStatus') === 'true' || searchParams.get('fixDuplicates') === 'true') {
    return NextResponse.json({ error: '请通过 PATCH 提交状态或排序变更' }, {
      status: 405, headers: { Allow: 'PATCH' },
    });
  }

  const view = searchParams.get('view');
  if (view) return feedView(request, view, searchParams);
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
