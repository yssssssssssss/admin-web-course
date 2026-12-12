import { getSessionUser } from '@/lib/server-session';
import { dashboardRpc, pageArgs, privateJson } from '@/lib/dashboard-api';

export async function GET(request: Request) {
  const session = await getSessionUser();
  if (!session) return privateJson({ error: '未登录' }, 401);
  const page = pageArgs(request);
  if (!page) return privateJson({ error: '分页参数无效' }, 400);
  return dashboardRpc('dashboard_activities', {
    p_actor: session.userId, ...page, p_published: new URL(request.url).searchParams.get('published') === '1',
  }, request.signal);
}
