import { NextResponse } from "next/server";
import { isUuid } from "@/lib/course-access";
import { updateActivitySortOrder } from "@/lib/services/community";
import { getSessionUser } from "@/lib/server-session";

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: "未登录" }, { status: 401 });

  const body = await request.json().catch(() => null);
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
