import { NextResponse } from "next/server";
import { updateActivitySortOrder } from "@/lib/services/community";
import { getSessionUser } from "@/lib/server-session";

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const ids = (body?.ids ?? []) as string[];
    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: "缺少有效的序列" }, { status: 400 });
    }
    await updateActivitySortOrder(ids);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[ACTIVITY SORT] error", error);
    return NextResponse.json({ error: "保存排序失败" }, { status: 500 });
  }
}