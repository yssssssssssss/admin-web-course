import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server-session';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { assertCourseOwner, getActiveStudentIds, isLearningProgressSuperAdmin } from '@/lib/learning-progress-admin';
import type { LearningProgressRecord, LearningProgressStudentSummary } from '@/types/learning-progress';

function toPercent(value: unknown) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 0;
}

export async function GET(request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: '用户未登录' }, { status: 401 });

  const { courseId } = await params;
  if (!courseId) return NextResponse.json({ error: '缺少课程ID' }, { status: 400 });

  try {
    const ownership = await assertCourseOwner(courseId, session.userId, isLearningProgressSuperAdmin(session.userId));
    if (!ownership.course) return NextResponse.json({ error: '课程不存在' }, { status: 404 });
    if (!ownership.allowed) return NextResponse.json({ error: '无权查看该课程学习进度' }, { status: 403 });

    const url = new URL(request.url);
    const page = Math.max(1, Number.parseInt(url.searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('pageSize') || '20', 10) || 20));
    const keyword = (url.searchParams.get('q') || '').trim().toLowerCase();
    const supabase = getSupabaseServiceClient();

    const [{ data: videos, error: videoError }, studentIds] = await Promise.all([
      supabase
        .from('course_chapters')
        .select('id, title, chapter_group, chapter_number')
        .eq('course_id', courseId)
        .order('chapter_number', { ascending: true }),
      getActiveStudentIds(courseId),
    ]);
    if (videoError) throw new Error('查询课程视频失败');

    const totalVideos = videos?.length || 0;
    const [{ data: users, error: userError }, { data: progress, error: progressError }] = await Promise.all([
      studentIds.length
        ? supabase.from('users').select('user_id, user_name, avatar_url').in('user_id', studentIds)
        : Promise.resolve({ data: [], error: null }),
      studentIds.length
        ? supabase.from('course_learning_progress').select('*').eq('course_id', courseId).in('user_id', studentIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (userError) throw new Error('查询课程学生失败');
    if (progressError) throw new Error('查询学习进度失败');

    const progressByUser = new Map<string, LearningProgressRecord[]>();
    for (const row of (progress || []) as LearningProgressRecord[]) {
      const list = progressByUser.get(row.user_id) || [];
      list.push(row);
      progressByUser.set(row.user_id, list);
    }

    const allSummaries = ((users || []) as Array<{ user_id: string; user_name?: string | null; avatar_url?: string | null }>)
      .map<LearningProgressStudentSummary>((user) => {
        const records = progressByUser.get(user.user_id) || [];
        const percentTotal = records.reduce((sum, row) => sum + toPercent(row.max_progress_percent), 0);
        const lastViewedAt = records
          .map((row) => row.last_viewed_at)
          .filter(Boolean)
          .sort()
          .pop() || null;
        return {
          userId: user.user_id,
          userName: user.user_name || '未命名用户',
          avatarUrl: user.avatar_url || null,
          percent: totalVideos ? Math.round((percentTotal / totalVideos) * 100) / 100 : 0,
          completedVideos: records.filter((row) => row.completed).length,
          totalVideos,
          started: records.length > 0,
          lastViewedAt,
        };
      });
    const summaries = allSummaries
      .filter((user) => !keyword || user.userName.toLowerCase().includes(keyword))
      .sort((a, b) => (b.lastViewedAt || '').localeCompare(a.lastViewedAt || '') || b.percent - a.percent);

    const totalStudents = allSummaries.length;
    const filteredStudents = summaries.length;
    const start = (page - 1) * pageSize;
    const students = summaries.slice(start, start + pageSize);
    const totalProgress = allSummaries.reduce((sum, student) => sum + student.percent, 0);
    const completedVideos = ((progress || []) as LearningProgressRecord[]).filter((row) => row.completed).length;

    return NextResponse.json({
      course: { id: courseId, title: ownership.course.title || '未命名课程' },
      stats: {
        totalVideos,
        totalStudents,
        startedStudents: allSummaries.filter((student) => student.started).length,
        completedVideos,
        averagePercent: totalStudents ? Math.round((totalProgress / totalStudents) * 100) / 100 : 0,
      },
      students,
      pagination: { page, pageSize, total: filteredStudents, totalPages: Math.ceil(filteredStudents / pageSize) },
    });
  } catch (error) {
    console.error('[learning-progress] 获取课程概览失败:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : '获取学习进度失败' }, { status: 500 });
  }
}
