// 教师学习进度查询的课程所有权与授权校验。

import { getSupabaseServiceClient } from '@/lib/supabase';

export function isLearningProgressSuperAdmin(userId: string) {
  const configured = (process.env.LEARNING_PROGRESS_SUPER_ADMIN_USER_IDS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  return configured.includes(userId);
}

export async function assertCourseOwner(courseId: string, userId: string, allowAllCourses = false) {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('courses')
    .select('course_id, title, user_id, owner_id')
    .eq('course_id', courseId)
    .maybeSingle();

  if (error) {
    console.error('[learning-progress] 查询课程所有权失败:', error);
    throw new Error('查询课程失败');
  }
  if (!data) return { course: null, allowed: false };

  const ownerId = data.owner_id || data.user_id;
  return { course: data, allowed: allowAllCourses || ownerId === userId };
}

export function isActiveAuthorization(record: {
  status?: string | null;
  start_date?: string | null;
  end_date?: string | null;
}, today = new Date()) {
  if (record.status !== 'active') return false;
  const date = today.toISOString().slice(0, 10);
  return (!record.start_date || record.start_date <= date) && (!record.end_date || record.end_date >= date);
}

export async function getActiveStudentIds(courseId: string) {
  const supabase = getSupabaseServiceClient();
  const { data, error } = await supabase
    .from('course_authorizations')
    .select('user_id, status, start_date, end_date')
    .eq('course_id', courseId);

  if (error) {
    console.error('[learning-progress] 查询课程授权失败:', error);
    throw new Error('查询课程授权失败');
  }

  return (data || []).filter((row) => isActiveAuthorization(row)).map((row) => row.user_id as string);
}
