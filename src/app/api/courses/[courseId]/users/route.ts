import { courseAccess, isUuid } from '@/lib/course-access';
import { dashboardRpc, pageArgs, privateJson } from '@/lib/dashboard-api';

type Context = { params: Promise<{ courseId: string }> };

export async function GET(request: Request, { params }: Context) {
  const access = await courseAccess((await params).courseId);
  if (access.error) return access.error;
  const page = pageArgs(request);
  if (!page) return privateJson({ error: '分页参数无效' }, 400);
  return dashboardRpc('dashboard_grants', {
    p_actor: access.session.userId, p_app: access.session.wechatAppId ?? null,
    p_course: access.courseId, ...page, p_query: new URL(request.url).searchParams.get('q')?.trim() ?? '',
  }, request.signal);
}

export async function POST(request: Request, { params }: Context) {
  const access = await courseAccess((await params).courseId);
  if (access.error) return access.error;
  const body = await request.json().catch(() => null);
  if (!isUuid(body?.user_id)) return privateJson({ error: '学员编号无效' }, 400);
  return dashboardRpc('change_grants', {
    p_actor: access.session.userId, p_app: access.session.wechatAppId ?? null,
    p_course: access.courseId, p_student: body.user_id, p_courses: [access.courseId],
    p_action: 'add', p_start: null, p_end: null, p_expected: null,
  });
}
