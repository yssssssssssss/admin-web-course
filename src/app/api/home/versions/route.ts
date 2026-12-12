import { getSessionUser } from '@/lib/server-session';
import { dashboardRpc, privateJson } from '@/lib/dashboard-api';
import { writeHome } from '@/lib/services/homeConfig';

export async function GET(request: Request) {
  const session = await getSessionUser();
  if (!session) return privateJson({ error: '未登录' }, 401);
  return dashboardRpc('dashboard_home_versions', { p_actor: session.userId }, request.signal);
}

export function POST(request: Request) {
  return writeHome(request, 'create');
}
