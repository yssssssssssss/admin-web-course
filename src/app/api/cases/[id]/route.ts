import { getSessionUser } from '@/lib/server-session';
import { isUuid } from '@/lib/course-access';
import { privateJson } from '@/lib/dashboard-api';
import { getCaseById } from '@/lib/services/cases';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionUser();
  if (!session) return privateJson({ error: '未登录' }, 401);
  const { id } = await params;
  if (!isUuid(id)) return privateJson({ error: '案例编号无效' }, 400);
  try {
    const data = await getCaseById(id, session.userId);
    return data ? privateJson({ data }) : privateJson({ error: '案例不存在或无权访问' }, 404);
  } catch {
    return privateJson({ error: '读取案例失败' }, 500);
  }
}
