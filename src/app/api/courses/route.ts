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

    const isMissingColumnError = (err: any) => {
      const message = String(err?.message || '');
      return err?.code === '42703' || (message.includes('column') && message.includes('does not exist'));
    };

    let data: any[] = [];
    let userIdQueryError: any = null;
    let ownerIdQueryError: any = null;

    // 优先按 user_id 查询
    const byUserId = await supabase
      .from('courses')
      .select('*')
      .eq('user_id', sessionUser.userId)
      .order('sort_number', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .order('course_id', { ascending: true });
    userIdQueryError = byUserId.error;

    if (userIdQueryError && !isMissingColumnError(userIdQueryError)) {
      console.error('按 user_id 查询课程失败:', userIdQueryError);
      return NextResponse.json(
        {
          error: '查询课程失败',
          details: userIdQueryError.message || '未知错误',
        },
        { status: 500 },
      );
    }

    if (Array.isArray(byUserId.data) && byUserId.data.length > 0) {
      data = applyCourseOrdering(byUserId.data);
    }

    // 若无结果，再按 owner_id 查询
    if (data.length === 0) {
      const byOwnerId = await supabase
        .from('courses')
        .select('*')
        .eq('owner_id', sessionUser.userId)
        .order('sort_number', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false })
        .order('course_id', { ascending: true });
      ownerIdQueryError = byOwnerId.error;

      if (ownerIdQueryError && !isMissingColumnError(ownerIdQueryError)) {
        console.error('按 owner_id 查询课程失败:', ownerIdQueryError);
        return NextResponse.json(
          {
            error: '查询课程失败',
            details: ownerIdQueryError.message || '未知错误',
          },
          { status: 500 },
        );
      }

      if (Array.isArray(byOwnerId.data) && byOwnerId.data.length > 0) {
        data = applyCourseOrdering(byOwnerId.data);
      }
    }

    // 仅在 user_id 与 owner_id 字段都不可用时，才回退到全量扫描
    if (data.length === 0 && userIdQueryError && ownerIdQueryError) {
      const scanAll = await supabase
        .from('courses')
        .select('*')
        .order('sort_number', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false })
        .order('course_id', { ascending: true });

      if (scanAll.error) {
        console.error('回退全量查询课程失败:', scanAll.error);
        return NextResponse.json(
          {
            error: '查询课程失败',
            details: scanAll.error.message || '未知错误',
          },
          { status: 500 },
        );
      }

      data = applyCourseOrdering(
        (scanAll.data || []).filter(
          (c: any) => c?.user_id === sessionUser.userId || c?.owner_id === sessionUser.userId
        ),
      );
    }

    // 确保返回的数据格式正确，为前端生成tab buttons做准备
    const formattedCourses = data.filter(course => !course.app_id || course.app_id === sessionUser.wechatAppId).map((course) => {
      const rawOwnerId = typeof course?.user_id !== 'undefined' ? course.user_id : course.owner_id;
      const rawOnshow = typeof course?.onshow !== 'undefined' ? course.onshow : course.is_show;
      return {
        id: course.course_id,
        course_id: course.course_id,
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
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('服务器错误:', error);
    return NextResponse.json({
      error: '服务器错误',
      details: error.message || '未知错误',
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
    }, { status: 500 });
  }
}
