import { courseAccess, isUuid } from '@/lib/course-access';
import { dashboardRpc, privateJson } from '@/lib/dashboard-api';

type Context = { params: Promise<{ courseId: string; userId: string }> };

async function scope({ params }: Context) {
  const { courseId, userId } = await params;
  const access = await courseAccess(courseId);
  if (access.error) return { error: access.error };
  if (!isUuid(userId)) return { error: privateJson({ error: '学员编号无效' }, 400) };
  return { args: {
    p_actor: access.session.userId, p_app: access.session.wechatAppId ?? null,
    p_course: access.courseId, p_student: userId,
  } };
}

export async function GET(request: Request, context: Context) {
  const { args, error } = await scope(context);
  if (error) return error;
  return dashboardRpc('grant_snapshot', args, request.signal);
}

const isDate = (value: unknown) => value == null || (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value));

export async function PUT(request: Request, context: Context) {
  const { args, error } = await scope(context);
  if (error) return error;
  const body = await request.json().catch(() => null);
  const courses = body?.courses ?? [args.p_course];
  const expected = body?.expected;
  if (!['active', 'revoked', 'expired'].includes(body?.status) ||
      !Array.isArray(courses) || !courses.every(isUuid) || !courses.includes(args.p_course) ||
      new Set(courses).size !== courses.length || !isDate(body.start_date) || !isDate(body.end_date) ||
      (body.courses && (!expected || typeof expected !== 'object' || Array.isArray(expected) ||
        typeof expected[args.p_course] !== 'string'))) {
    return privateJson({ error: '授权参数无效' }, 400);
  }
  return dashboardRpc('change_grants', {
    ...args, p_courses: courses, p_action: body.status, p_start: body.start_date ?? null,
    p_end: body.end_date ?? null, p_expected: expected ?? null,
  });
}

export async function DELETE(request: Request, context: Context) {
  const { args, error } = await scope(context);
  if (error) return error;
  const version = request.headers.get('if-match')?.replace(/^"|"$/g, '');
  return dashboardRpc('change_grants', {
    ...args, p_courses: [args.p_course], p_action: 'delete', p_start: null, p_end: null,
    p_expected: version ? { [args.p_course]: version } : null,
  });
}
