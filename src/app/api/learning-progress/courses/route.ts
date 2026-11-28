import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server-session';
import { getSupabaseServiceClient } from '@/lib/supabase';
import { isLearningProgressSuperAdmin } from '@/lib/learning-progress-admin';

export async function GET() {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: '用户未登录' }, { status: 401 });

  const supabase = getSupabaseServiceClient();
  let query = supabase.from('courses').select('course_id, title, created_at, sort_number');
  query = isLearningProgressSuperAdmin(session.userId)
    ? query
    : query.or(`owner_id.eq.${session.userId},user_id.eq.${session.userId}`);

  const { data, error } = await query
    .order('sort_number', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });
  if (error) {
    console.error('[learning-progress] 查询可见课程失败:', error);
    return NextResponse.json({ error: '查询课程失败' }, { status: 500 });
  }
  return NextResponse.json({ courses: data || [] });
}
