import { NextResponse } from 'next/server';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { getSessionUser } from '@/lib/server-session';

const applyCourseOrdering = <T extends { sort_number?: number | null; created_at?: string | null; course_id?: string | null }>(courses: T[]) =>
  [...courses].sort((a, b) => {
    const sortA = typeof a.sort_number === 'number' && Number.isFinite(a.sort_number)
      ? a.sort_number
      : Number.MAX_SAFE_INTEGER;
    const sortB = typeof b.sort_number === 'number' && Number.isFinite(b.sort_number)
      ? b.sort_number
      : Number.MAX_SAFE_INTEGER;
    if (sortA !== sortB) {
      return sortA - sortB;
    }

    const createdA = typeof a.created_at === 'string' ? new Date(a.created_at).getTime() : 0;
    const createdB = typeof b.created_at === 'string' ? new Date(b.created_at).getTime() : 0;
    if (createdA !== createdB) {
      return createdB - createdA;
    }

    return String(a.course_id || '').localeCompare(String(b.course_id || ''));
  });

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const onshowParam = url.searchParams.get('onshow');
    const filterOnshow =
      typeof onshowParam === 'string' && ['true', '1', 'on', 'yes'].includes(onshowParam.toLowerCase());

    // 获取会话用户，确保用户已登录
    const sessionUser = await getSessionUser();
    if (!sessionUser) {
      return NextResponse.json({ error: '用户未登录' }, { status: 401 });
    }

    // 使用服务端 Supabase 客户端，避免匿名密钥的RLS限制
    const supabase = getSupabaseServiceClient();

    const byOwner = (column: 'user_id' | 'owner_id') => supabase
      .from('courses')
      .select('*')
      .eq(column, sessionUser.userId)
      .order('sort_number', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .order('course_id', { ascending: true });
    const isMissingColumn = (error: { code: string; message: string }) =>
      error.code === '42703' || /column .*does not exist/.test(error.message);

    const primary = await byOwner('user_id');
    if (primary.error && !isMissingColumn(primary.error)) throw primary.error;
    let data = primary.data ?? [];
    if (!data.length) {
      const fallback = await byOwner('owner_id');
      if (fallback.error && (primary.error || !isMissingColumn(fallback.error))) throw fallback.error;
      data = fallback.data ?? [];
    }

    // Match courseAccess even when a legacy owner_id disagrees with user_id.
    const formattedCourses = data.filter(course =>
      (course.user_id ?? course.owner_id) === sessionUser.userId &&
      (!course.app_id || course.app_id === sessionUser.wechatAppId)
    ).map((course) => {
      const rawOwnerId = course.user_id ?? course.owner_id;
      const rawOnshow = typeof course?.onshow !== 'undefined' ? course.onshow : course.is_show;
      return {
        id: course.course_id || course.id,
        course_id: course.course_id || course.id,
        title: course.title || '未命名课程',
        description: course.description || '',
        created_at: course.created_at,
        owner_id: rawOwnerId,
        sort_number: typeof course?.sort_number === 'number' ? course.sort_number : null,
        cover_image: course.cover_image || null,
        onshow: typeof rawOnshow === 'boolean' ? rawOnshow : !!rawOnshow,
        is_free: !!course.is_free,
      };
    });
    const orderedCourses = applyCourseOrdering(formattedCourses);
    const result = filterOnshow ? orderedCourses.filter((c) => !!c.onshow) : orderedCourses;
    return NextResponse.json(result, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('查询课程失败:', error);
    return NextResponse.json({ error: '查询课程失败' }, { status: 500 });
  }
}
