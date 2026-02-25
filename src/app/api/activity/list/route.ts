import { NextResponse } from "next/server";
import { listActivities } from "@/lib/services/community";
import { getSessionUser } from "@/lib/server-session";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  try {
    const data = await listActivities(session.userId); // 传递user_id参数，只返回当前用户的活动
    return NextResponse.json({ data });
  } catch (error) {
    console.error("[ACTIVITY LIST] error", error);
    return NextResponse.json({ error: "获取活动列表失败" }, { status: 500 });
  }
}