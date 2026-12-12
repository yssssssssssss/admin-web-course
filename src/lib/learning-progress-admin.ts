import { NextResponse } from 'next/server';
import { isUuid } from '@/lib/course-access';
import { getSessionUser } from '@/lib/server-session';
import { getSupabaseServiceClient } from '@/lib/supabase';

function isLearningProgressSuperAdmin(userId: string) {
  const configured = (process.env.LEARNING_PROGRESS_SUPER_ADMIN_USER_IDS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return configured.includes(userId);
}

export async function learningProgressResponse(
  request: Request,
  courseId: string | null,
  studentId: string | null,
) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: '用户未登录' }, { status: 401 });

  if (courseId !== null && !isUuid(courseId)) return NextResponse.json({ error: '课程ID无效' }, { status: 400 });

  if (studentId !== null && !isUuid(studentId)) {
    return NextResponse.json({ error: '学生ID无效' }, { status: 400 });
  }

  const searchParams = courseId && !studentId ? new URL(request.url).searchParams : new URLSearchParams();
  const page = Math.max(1, Number.parseInt(searchParams.get('page') || '', 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(searchParams.get('pageSize') || '', 10) || 20));
  if (page > 2147483647) return NextResponse.json({ error: '页码无效' }, { status: 400 });

  try {
    const { data, error } = await getSupabaseServiceClient().rpc('course_learning_report', {
      p_course_id: courseId,
      p_actor: session.userId,
      p_student_id: studentId,
      p_app_id: session.wechatAppId ?? null,
      p_allow_all: isLearningProgressSuperAdmin(session.userId),
      p_page: page,
      p_size: pageSize,
      p_query: (searchParams.get('q') || '').trim(),
    }).abortSignal(request.signal);

    if (error?.code === 'P0401') return NextResponse.json({ error: '学生不在有效授权范围内' }, { status: 403 });
    if (error?.code === 'P0402') return NextResponse.json({ error: '学生不存在' }, { status: 404 });
    if (error?.code === 'P0404') return NextResponse.json({ error: '课程不存在' }, { status: 404 });
    if (error?.code === 'P0403') return NextResponse.json({ error: '无权查看该课程学习进度' }, { status: 403 });
    if (error || !data) throw error;
    return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    if (!request.signal.aborted) console.error('[learning-progress] 获取学习进度失败', error);
    return NextResponse.json({ error: '获取学习进度失败' }, { status: 500 });
  }
}
