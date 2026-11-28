import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server-session';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { assertCourseOwner, isActiveAuthorization, isLearningProgressSuperAdmin } from '@/lib/learning-progress-admin';
import type { LearningProgressRecord, LearningProgressVideo } from '@/types/learning-progress';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ courseId: string; userId: string }> },
) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: '用户未登录' }, { status: 401 });

  const { courseId, userId } = await params;
  if (!courseId || !userId) return NextResponse.json({ error: '缺少课程或用户ID' }, { status: 400 });

  try {
    const ownership = await assertCourseOwner(courseId, session.userId, isLearningProgressSuperAdmin(session.userId));
    if (!ownership.course) return NextResponse.json({ error: '课程不存在' }, { status: 404 });
    if (!ownership.allowed) return NextResponse.json({ error: '无权查看该课程学习进度' }, { status: 403 });

    const supabase = getSupabaseServiceClient();
    const [{ data: authorization, error: authorizationError }, { data: user, error: userError }, { data: videos, error: videoError }, { data: progress, error: progressError }] = await Promise.all([
      supabase.from('course_authorizations').select('status, start_date, end_date').eq('course_id', courseId).eq('user_id', userId).order('created_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('users').select('user_id, user_name, avatar_url').eq('user_id', userId).maybeSingle(),
      supabase.from('course_chapters').select('id, title, chapter_group, chapter_number').eq('course_id', courseId).order('chapter_number', { ascending: true }),
      supabase.from('course_learning_progress').select('*').eq('course_id', courseId).eq('user_id', userId),
    ]);
    if (authorizationError) throw new Error('查询课程授权失败');
    if (!authorization || !isActiveAuthorization(authorization)) return NextResponse.json({ error: '学生不在有效授权范围内' }, { status: 403 });
    if (userError || !user) return NextResponse.json({ error: '学生不存在' }, { status: 404 });
    if (videoError) throw new Error('查询课程视频失败');
    if (progressError) throw new Error('查询学习进度失败');

    const progressByVideo = new Map<string, LearningProgressRecord>();
    for (const row of (progress || []) as LearningProgressRecord[]) progressByVideo.set(row.video_id, row);
    const detail = ((videos || []) as Array<{ id: string; title: string; chapter_group?: string | null; chapter_number?: number | null }>)
      .map<LearningProgressVideo>((video) => {
        const record = progressByVideo.get(video.id);
        return {
          videoId: video.id,
          title: video.title || '未命名视频',
          chapterGroup: video.chapter_group || null,
          chapterNumber: video.chapter_number ?? null,
          percent: Number(record?.max_progress_percent || 0),
          completed: Boolean(record?.completed),
          lastPositionSeconds: Number(record?.last_position_seconds || 0),
          lastViewedAt: record?.last_viewed_at || null,
        };
      });

    return NextResponse.json({
      student: { userId: user.user_id, userName: user.user_name || '未命名用户', avatarUrl: user.avatar_url || null },
      videos: detail,
    });
  } catch (error) {
    console.error('[learning-progress] 获取学生明细失败:', error);
    return NextResponse.json({ error: error instanceof Error ? error.message : '获取学习进度失败' }, { status: 500 });
  }
}
