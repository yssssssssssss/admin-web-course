import { dashboardRpc, privateJson } from '@/lib/dashboard-api';
import { NextResponse } from "next/server";
import { isUuid } from "@/lib/course-access";
import { updateActivitySortOrder } from "@/lib/services/community";
import { getSessionUser } from "@/lib/server-session";

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const body = await request.json().catch(() => null);
  if (body?.id !== undefined) {
    if (!isUuid(body.id) || !Number.isInteger(body.rank) || body.rank < 1 ||
        !Number.isInteger(body.pageSize) || body.pageSize < 1 || body.pageSize > 50 ||
        typeof body.version !== 'string' || !/^[a-f0-9]{32}$/.test(body.version)) {
      return privateJson({ error: '排序数据无效，请刷新活动列表' }, 400);
    }
    return dashboardRpc('move_activity', {
      p_actor: session.userId, p_id: body.id, p_rank: body.rank,
      p_size: body.pageSize, p_expected: body.version,
    });
  }
  // Older clients submit their full order and the original sort numbers.
  const ids: unknown = body?.ids;
  const expected: Record<string, unknown> | undefined = body?.expected;
  if (!Array.isArray(ids) || !ids.length || !ids.every(isUuid) ||
      new Set(ids).size !== ids.length || !expected || typeof expected !== 'object' ||
      Array.isArray(expected) || Object.keys(expected).length !== ids.length ||
      ids.some(id => !Object.hasOwn(expected, id) ||
        (expected[id] !== null && !Number.isInteger(expected[id])))) {
    return NextResponse.json({ error: "排序数据无效，请刷新活动列表" }, { status: 400 });
  }

  try {
    const result = await updateActivitySortOrder(session.userId, ids, expected);
    if (result.conflict) {
      return NextResponse.json({ error: "活动列表已变化或未加载完整，请重新确认排序" }, { status: 409 });
    }
    return NextResponse.json({ success: true, changed: result.changed });
  } catch {
    return NextResponse.json({ error: "保存排序失败" }, { status: 500 });
  }
}
